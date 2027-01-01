#!/usr/bin/env node
"use strict";
const {createReadStream} = require("node:fs");
const {NoSupportedCallsError,parseChunks,decodeUtf8,findLoops,summarize,detailedReport,compareReports,repeatRate,rateDeltaPoints} = require("./analyze");

const usage = "Usage: node cli.js [options] [--] <session.jsonl | -> [baseline.jsonl | -]";
function usageError(reason) {
  return new Error(reason + "\n" + usage + "\nRun node cli.js --help for options and examples.");
}

async function inspect(path, {near, details, text}, role) {
  let session;
  try {
    const input = path === "-" ? process.stdin : createReadStream(path);
    session = await parseChunks(decodeUtf8(input));
  } catch (error) {
    let message = error.code || error.message;
    if (error instanceof NoSupportedCallsError && error.firstMalformedLine) {
      message += " Line " + error.firstMalformedLine + ": " + error.firstMalformedReason + ".";
      for (const detail of additionalErrors(error, role)) message += "\n" + detail;
    }
    throw new Error(role + ": " + message, {cause:error});
  }
  const {calls,malformed,firstMalformedLine} = session;
  const loops = near ? findLoops(calls,true) : session.loops;
  const report = {...summarize(calls,loops,text),malformed,firstMalformedLine};
  if (text) {
    report.widest = loops.reduce((width,loop) => Math.max(width,loop.width),0);
    report.diagnostics = session.diagnostics;
    report.malformedReasons = session.malformedReasons;
  }
  return {
    report: details ? detailedReport(report,calls,loops,near,session.diagnostics) : report,
    firstMalformedReason: session.firstMalformedReason
  };
}

function* additionalErrors(report, role) {
  for (const [line,reason] of report.malformedReasons) {
    if (line === report.firstMalformedLine) continue;
    yield "Skipped line " + line + " (" + role + "): " + reason;
  }
  const remaining = report.malformed - report.malformedReasons.size;
  if (remaining) yield "Not shown (" + role + "): " + quantity(remaining,"additional malformed line");
}

function quantity(count, noun) {
  return count + " " + noun + (count === 1 ? "" : "s");
}

async function main(args) {
  const separator = args.indexOf("--");
  const options = separator < 0 ? args : args.slice(0,separator);
  const filenames = separator < 0 ? [] : args.slice(separator + 1);
  if (options.includes("--help")) {
    console.log(usage + `

Read one UTF-8 JSONL event per line. Use - for standard input in either
position, at most once. Add a baseline to compare repeat counts and rates.
The repeat delta is the current count minus the baseline count.
LoopLens looks for adjacent patterns of 1 to 12 calls per pass.

Matching and output
  --near    Ignore timeout, timeout_ms, yield_time_ms and description fields
            and outer whitespace on single-line commands.
  --json    Print aggregate JSON. Repeat rates are fractions.
  --loops   Print detailed JSON with source lines and timing diagnostics.
  --require-timing  Require measurable repeat intervals in both inputs.
  --strict  Reject skipped malformed lines in either file.
  --        Treat remaining arguments as paths, including names like --near.
  --help    Show these instructions.

Current session limits (N is a non-negative integer)
  --max-repeats=N         Repeated calls
  --max-repeat-tokens=N   Estimated repeated argument tokens
  --max-repeat-percent=N  Percentage of calls repeated (0 to 100)

Allowed increases over a required baseline
  --max-repeat-increase=N  Additional repeated calls
  --max-token-increase=N   Additional estimated repeated argument tokens
  --max-rate-increase=N    Repeat rate increase in percentage points (0 to 100)

Argument tokens are estimated per repeated call by dividing the serialized
argument length in UTF-16 code units by four and rounding up.

Exit codes
  0  Analysis succeeded within all limits.
  1  Invalid arguments or unreadable input prevented analysis.
  2  A limit was exceeded. Equality passes.
  3  Strict mode found malformed lines. This takes priority over budgets.
Reports go to stdout even on exit 2 or 3. Diagnostics go to stderr.

Examples
  node cli.js examples/claude-code.jsonl
  node cli.js --near --json - examples/codex.jsonl < examples/gemini-cli.jsonl
  node cli.js --loops examples/mixed-timing.jsonl
  node cli.js --max-repeat-percent=40 examples/claude-code.jsonl`);
    return;
  }
  const budgetOptions = new Set();
  function threshold(flag) {
    const prefix = flag + "=";
    if (options.includes(flag)) {
      throw usageError("Supply a non-negative integer using " + prefix + "N with no spaces.");
    }
    const matches = options.filter(arg => arg.startsWith(prefix));
    if (!matches.length) return Infinity;
    const value = matches[0].slice(prefix.length);
    if (matches.length > 1 || !/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) {
      throw new Error(flag + " requires one non-negative integer.");
    }
    budgetOptions.add(matches[0]);
    return Number(value);
  }
  const limit = threshold("--max-repeats");
  const tokenLimit = threshold("--max-repeat-tokens");
  const percentLimit = threshold("--max-repeat-percent");
  if (Number.isFinite(percentLimit) && percentLimit > 100) {
    throw new Error("--max-repeat-percent must be between 0 and 100.");
  }
  const increase = threshold("--max-repeat-increase");
  const tokenIncrease = threshold("--max-token-increase");
  const rateIncrease = threshold("--max-rate-increase");
  if (Number.isFinite(rateIncrease) && rateIncrease > 100) {
    throw new Error("--max-rate-increase must be between 0 and 100.");
  }
  const paths = options.filter(arg => !["--near","--json","--loops","--strict","--require-timing"].includes(arg) &&
    !budgetOptions.has(arg));
  if (paths.some(path => path.startsWith("--"))) {
    throw usageError("Unknown option. Put -- before filenames beginning with --.");
  }
  paths.push(...filenames);
  if (!paths.length || paths.includes("")) throw usageError("Provide a non-empty path or - for each input.");
  if (paths.length > 2) throw usageError("Provide one session and at most one baseline.");
  if (paths[0] === "-" && paths[1] === "-") throw usageError("Use standard input (-) only once.");
  if (Number.isFinite(increase) && paths.length !== 2) throw new Error("--max-repeat-increase requires a baseline.");
  if (Number.isFinite(tokenIncrease) && paths.length !== 2) throw new Error("--max-token-increase requires a baseline.");
  if (Number.isFinite(rateIncrease) && paths.length !== 2) throw new Error("--max-rate-increase requires a baseline.");
  const details = options.includes("--loops");
  const settings = {near:options.includes("--near"),details,text:!details && !options.includes("--json")};
  const inputs = {session: await inspect(paths[0],settings,"session")};
  if (paths[1]) inputs.baseline = await inspect(paths[1],settings,"baseline");
  const session = inputs.session.report;
  const result = inputs.baseline ? compareReports(session,inputs.baseline.report) : {session};
  if (options.includes("--strict") && (session.malformed || result.baseline?.malformed)) {
    process.exitCode = 3;
    for (const [role,{report,firstMalformedReason}] of Object.entries(inputs)) {
      if (report.malformed) {
        console.error(role + ": --strict rejected malformed input at line " + report.firstMalformedLine +
          ": " + firstMalformedReason);
      }
    }
  } else {
    const exceeded = [];
    if (session.repeats > limit) exceeded.push("--max-repeats=" + limit);
    if (session.tokens > tokenLimit) exceeded.push("--max-repeat-tokens=" + tokenLimit);
    if (session.repeats * 100 > percentLimit * session.calls) {
      exceeded.push("--max-repeat-percent=" + percentLimit);
    }
    if (result.repeatDelta > increase) exceeded.push("--max-repeat-increase=" + increase);
    if (result.tokenDelta > tokenIncrease) exceeded.push("--max-token-increase=" + tokenIncrease);
    if (result.baseline && Number.isFinite(rateIncrease)) {
      const baseline = result.baseline;
      const difference = BigInt(session.repeats) * BigInt(baseline.calls) -
        BigInt(baseline.repeats) * BigInt(session.calls);
      if (difference * 100n > BigInt(rateIncrease) * BigInt(session.calls) * BigInt(baseline.calls)) {
        exceeded.push("--max-rate-increase=" + rateIncrease);
      }
    }
    if (options.includes("--require-timing")) {
      for (const role of ["session","baseline"]) {
        if (result[role]?.seconds === null) exceeded.push("--require-timing (" + role + ")");
      }
    }
    if (exceeded.length) {
      process.exitCode = 2;
      console.error("Exceeded budgets: " + exceeded.join(", "));
    }
  }
  if (!settings.text) return console.log(JSON.stringify(result));
  console.log("Matching mode: " + (settings.near ? "near" : "exact"));
  for (const key of ["session","baseline"]) {
    const report = result[key];
    if (!report) continue;
    const width = report.widest ? quantity(report.widest,"step") : "none";
    console.log(key + ": " + quantity(report.calls,"call") + ", " + quantity(report.loops,"loop") + ", " +
      quantity(report.repeats,"repeat") + ", ~" + quantity(report.tokens,"argument token") + ", " +
      (report.seconds === null ? "time unavailable" : "~" + report.seconds + "s") +
      ", " + quantity(report.malformed,"malformed line") +
      (report.malformed ? " (first at line " + report.firstMalformedLine + ")" : ""));
    if (report.malformed) {
      console.log("First error (" + key + "): " + inputs[key].firstMalformedReason);
      for (const detail of additionalErrors(report, key)) console.log(detail);
    }
    const {duplicateCalls,firstDuplicateLine,firstDuplicateOriginalLine} = report.diagnostics;
    if (duplicateCalls) {
      console.log("Duplicate calls skipped (" + key + "): " + duplicateCalls +
        " · first at line " + firstDuplicateLine + " (original at line " + firstDuplicateOriginalLine +
        ", call " + report.diagnostics.firstDuplicateOriginalCall + ")");
    }
    const untimed = report.repeats - report.timedIntervals;
    const reasons = report.timingIssues.map(issue =>
      issue === "missing" ? "missing timestamps" : "reversed timestamps"
    );
    const timingNote = reasons.length ? " (" + reasons.join(", ") + ")" : "";
    const location = untimed ? " · first at line " + report.firstUntimedRepeatLine : "";
    console.log("Untimed repeats (" + key + "): " + untimed + " of " + report.repeats + timingNote + location);
    console.log("Widest pattern (" + key + "): " + width);
  }
  const percent = new Intl.NumberFormat("en", {style:"percent", maximumFractionDigits:1});
  if (result.baseline) {
    console.log("Repeat delta: " + result.repeatDelta);
    console.log("Estimated argument token delta: " + result.tokenDelta);
    console.log("Estimated time delta: " +
      (result.secondsDelta === null ? "unavailable" : result.secondsDelta + "s"));
    console.log("Repeat rate (current / baseline): " +
      percent.format(result.session.repeatRate) + " / " + percent.format(result.baseline.repeatRate));
    const change = rateDeltaPoints(result.session.repeatRate,result.baseline.repeatRate);
    const points = new Intl.NumberFormat("en",{signDisplay:"exceptZero",maximumFractionDigits:3});
    console.log("Repeat rate change: " + points.format(change) + " percentage points");
  } else {
    console.log("Repeat rate: " + percent.format(repeatRate(session)));
  }
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.code || error.message);
  process.exitCode = 1;
});

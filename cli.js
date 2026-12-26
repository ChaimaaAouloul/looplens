#!/usr/bin/env node
"use strict";
const {createReadStream} = require("node:fs");
const {parseChunks,decodeUtf8,findLoops,summarize,detailedReport,compareReports,repeatRate,rateDeltaPoints} = require("./analyze");

const usage = "Usage: node cli.js [--near] [--strict] [--json] [--loops] [--max-repeats=N] [--max-repeat-tokens=N] [--max-repeat-percent=N] [--max-repeat-increase=N] [--max-token-increase=N] [--max-rate-increase=N] [--] <session.jsonl | -> [baseline.jsonl]";
async function inspect(path, {near, details, text}, role) {
  let session;
  try {
    const input = path === "-" ? process.stdin : createReadStream(path);
    session = await parseChunks(decodeUtf8(input));
  } catch (error) {
    throw new Error(role + ": " + (error.code || error.message), {cause:error});
  }
  const {calls,malformed,firstMalformedLine} = session;
  const loops = near ? findLoops(calls,true) : session.loops;
  const report = {...summarize(calls,loops,text),malformed,firstMalformedLine};
  if (text) report.widest = loops.reduce((width,loop) => Math.max(width,loop.width),0);
  return details ? detailedReport(report,calls,loops,near,session.diagnostics) : report;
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
Exceeded budgets are listed on stderr. Reports go to stdout.
LoopLens looks for adjacent patterns of 1 to 12 calls per pass.
Argument tokens are estimated per repeated call by dividing the serialized
argument length in UTF-16 code units by four and rounding up.

  --strict  Exit with status 3 if either report skipped malformed lines. Takes priority over budgets.
  --near  Ignore timeout settings, descriptions and outer whitespace on single-line commands.
  --loops Include matching mode, loop positions and estimates. Implies --json.
  --max-repeats=N  Exit with status 2 if current repeats exceed N. Still print the report.
  --max-repeat-tokens=N  Exit with status 2 if estimated repeated argument tokens exceed N.
  --max-repeat-percent=N  Exit with status 2 above N percent repeated calls (whole number, 0 to 100).
  --max-repeat-increase=N  Exit with status 2 if repeats grow by more than N over the baseline.
  --max-token-increase=N  Exit with status 2 if estimated repeat tokens grow by more than N over the baseline.
  --max-rate-increase=N  Exit with status 2 if the repeat rate rises by more than N percentage points (0 to 100).
  --json  Print aggregate results as JSON. Repeat rates are fractions.
  --      Treat remaining arguments as paths, including names like --near.
  --help  Show these instructions.

Examples
  node cli.js examples/claude-code.jsonl
  node cli.js --near --json - examples/codex.jsonl < examples/gemini-cli.jsonl`);
    return;
  }
  const budgetOptions = new Set();
  function threshold(flag) {
    const prefix = flag + "=";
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
  const paths = options.filter(arg => !["--near","--json","--loops","--strict"].includes(arg) &&
    !budgetOptions.has(arg));
  if (paths.some(path => path.startsWith("--"))) throw new Error(usage);
  paths.push(...filenames);
  if (!paths.length || paths.length > 2 || paths.includes("") ||
      paths.every(path => path === "-") && paths.length > 1) {
    throw new Error(usage);
  }
  if (Number.isFinite(increase) && paths.length !== 2) throw new Error("--max-repeat-increase requires a baseline.");
  if (Number.isFinite(tokenIncrease) && paths.length !== 2) throw new Error("--max-token-increase requires a baseline.");
  if (Number.isFinite(rateIncrease) && paths.length !== 2) throw new Error("--max-rate-increase requires a baseline.");
  const details = options.includes("--loops");
  const settings = {near:options.includes("--near"),details,text:!details && !options.includes("--json")};
  const session = await inspect(paths[0],settings,"session");
  const result = paths[1] ? compareReports(session,await inspect(paths[1],settings,"baseline")) : {session};
  if (options.includes("--strict") && (session.malformed || result.baseline?.malformed)) {
    process.exitCode = 3;
    for (const role of ["session","baseline"]) {
      const report = result[role];
      if (report?.malformed) {
        console.error(role + ": --strict rejected malformed input at line " + report.firstMalformedLine);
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

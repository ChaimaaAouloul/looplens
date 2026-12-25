#!/usr/bin/env node
"use strict";
const {createReadStream} = require("node:fs");
const {parseChunks,decodeUtf8,findLoops,summarize,detailedReport,compareReports,repeatRate} = require("./analyze");

const usage = "Usage: node cli.js [--near] [--json] [--loops] [--max-repeats=N] [--] <session.jsonl | -> [baseline.jsonl]";
async function inspect(path, {near, details}, role) {
  let session;
  try {
    const input = path === "-" ? process.stdin : createReadStream(path);
    session = await parseChunks(decodeUtf8(input));
  } catch (error) {
    throw new Error(role + ": " + (error.code || error.message), {cause:error});
  }
  const {calls,malformed,firstMalformedLine} = session;
  const loops = near ? findLoops(calls,true) : session.loops;
  const report = {...summarize(calls,loops),malformed,firstMalformedLine};
  return details ? detailedReport(report,calls,loops,near) : report;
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

  --near  Ignore timeout settings, descriptions and outer whitespace on single-line commands.
  --loops Include matching mode, loop positions and estimates. Implies --json.
  --max-repeats=N  Exit with status 2 if current repeats exceed N. Still print the report.
  --json  Print aggregate results as JSON. Repeat rates are fractions.
  --      Treat remaining arguments as paths, including names like --near.
  --help  Show these instructions.

Examples
  node cli.js examples/claude-code.jsonl
  node cli.js --near --json - examples/codex.jsonl < examples/gemini-cli.jsonl`);
    return;
  }
  const budgets = options.filter(arg => arg.startsWith("--max-repeats="));
  const limit = budgets[0]?.slice("--max-repeats=".length);
  if (budgets.length > 1 || (limit !== undefined && (!/^\d+$/.test(limit) || !Number.isSafeInteger(Number(limit))))) {
    throw new Error("--max-repeats requires one non-negative integer.");
  }
  const paths = options.filter(arg => !["--near","--json","--loops",...budgets].includes(arg));
  if (paths.some(path => path.startsWith("--"))) throw new Error(usage);
  paths.push(...filenames);
  if (!paths.length || paths.length > 2 ||
      paths.every(path => path === "-") && paths.length > 1) {
    throw new Error(usage);
  }
  const settings = {near:options.includes("--near"),details:options.includes("--loops")};
  const session = await inspect(paths[0],settings,"session");
  const result = paths[1] ? compareReports(session,await inspect(paths[1],settings,"baseline")) : {session};
  if (limit !== undefined && session.repeats > Number(limit)) process.exitCode = 2;
  if (settings.details || options.includes("--json")) return console.log(JSON.stringify(result));
  for (const key of ["session","baseline"]) {
    const report = result[key];
    if (!report) continue;
    console.log(key + ": " + report.calls + " calls, " + report.loops + " loops, " +
      report.repeats + " repeats, ~" + report.tokens + " argument tokens, " +
      (report.seconds === null ? "time unavailable" : "~" + report.seconds + "s") +
      ", " + report.malformed + " malformed lines" +
      (report.malformed ? " (first at line " + report.firstMalformedLine + ")" : ""));
  }
  const percent = new Intl.NumberFormat("en", {style:"percent", maximumFractionDigits:1});
  if (result.baseline) {
    console.log("Repeat delta: " + result.repeatDelta);
    console.log("Estimated argument token delta: " + result.tokenDelta);
    console.log("Estimated time delta: " +
      (result.secondsDelta === null ? "unavailable" : result.secondsDelta + "s"));
    console.log("Repeat rate (current / baseline): " +
      percent.format(result.session.repeatRate) + " / " + percent.format(result.baseline.repeatRate));
  } else {
    console.log("Repeat rate: " + percent.format(repeatRate(session)));
  }
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.code || error.message);
  process.exitCode = 1;
});

"use strict";
const {performance} = require("node:perf_hooks");
const {decodeUtf8, parseChunks, findLoops, summarize} = require("./analyze");

function read(path) {
  return JSON.stringify({type:"response_item",payload:{
    type:"function_call",name:"read",arguments:JSON.stringify({path})
  }}) + "\n";
}

function* repeatedPairs() {
  const block = Buffer.from((read("a") + read("b")).repeat(250));
  for (let i = 0; i < 200; i++) yield block;
}

function* longResult() {
  yield Buffer.from(read("a") + '{"type":"response_item","payload":{"type":"function_call_output","output":"');
  const chunk = Buffer.alloc(64 * 1024, 120);
  for (let i = 0; i < 512; i++) yield chunk;
  yield Buffer.from('"}}\n' + read("a"));
}

function* changingTimeouts() {
  const rows = Array.from({length:500}, (_, timeout) => JSON.stringify({
    type:"response_item",payload:{
      type:"function_call",name:"exec_command",arguments:JSON.stringify({cmd:"pwd",timeout})
    }
  }));
  const block = Buffer.from(rows.join("\n") + "\n");
  for (let i = 0; i < 200; i++) yield block;
}

async function measure(scenario, chunks, near = false) {
  let bytes = 0;
  function* counted() {
    for (const chunk of chunks) {
      bytes += chunk.byteLength;
      yield chunk;
    }
  }
  const start = performance.now();
  const {calls,loops,malformed} = await parseChunks(decodeUtf8(counted()));
  const report = summarize(calls,near ? findLoops(calls,true) : loops);
  const elapsedMs = Math.round(performance.now() - start);
  return {scenario,bytes,elapsedMs,calls:report.calls,loops:report.loops,repeats:report.repeats,malformed};
}

async function main() {
  console.log(JSON.stringify(await measure("repeated pairs",repeatedPairs())));
  console.log(JSON.stringify(await measure("32 MiB result",longResult())));
  console.log(JSON.stringify(await measure("near retries",changingTimeouts(),true)));
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

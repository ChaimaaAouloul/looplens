"use strict";
const assert = require("node:assert/strict");
const {pathToFileURL} = require("node:url");
const {chromium} = require("@playwright/test");

async function measure(browser, rows) {
  const page = await browser.newPage({offline:true});
  await page.goto(pathToFileURL("index.html").href);
  const result = await page.evaluate(async count => {
    const row = path => JSON.stringify({role:"assistant",content:[
      {type:"tool_use",name:"Read",input:{path}}
    ]}) + "\n";
    const padding = 8 * 1024 * 1024 / count - row("").length;
    const file = new File([row("x".repeat(padding)).repeat(count)],"synthetic.jsonl");
    const signal = new AbortController().signal;
    const start = performance.now();
    const parsed = await parseChunks(decodeUtf8(readFileChunks(file,signal)));
    const ready = performance.now();
    show(parsed,false);
    // Force synchronous layout before stopping the timer.
    const height = document.body.offsetHeight;
    const rendered = performance.now();
    return {
      bytes:file.size,calls:parsed.calls.length,loops:parsed.loops.length,
      malformed:parsed.malformed,height,
      parseMs:Math.round(ready-start),renderMs:Math.round(rendered-ready)
    };
  },rows);
  await page.close();
  assert.equal(result.bytes,8388608);
  assert.equal(result.calls,rows);
  assert.equal(result.malformed,0);
  assert.equal(result.loops,1);
  assert.ok(result.height > 0);
  console.log(JSON.stringify(result));
}

async function measureLookup(browser) {
  const page = await browser.newPage({offline:true});
  await page.goto(pathToFileURL("index.html").href);
  const result = await page.evaluate(async () => {
    const pairs = Array.from({length:50000},(_,index) => {
      const row = JSON.stringify({role:"assistant",content:[
        {type:"tool_use",name:"Read",input:{path:"file-" + index}}
      ]}) + "\n";
      return row + row;
    });
    const file = new File([pairs.join("")],"pairs.jsonl");
    const start = performance.now();
    await load(file);
    const field = document.getElementById("source-line");
    field.value = "100000";
    const ready = performance.now();
    field.form.requestSubmit();
    const selected = document.activeElement.textContent;
    const end = performance.now();
    return {
      bytes:file.size,expectedLoops:pairs.length,selected,
      importMs:Math.round(ready-start),lookupMs:Math.round(end-ready)
    };
  });
  await page.close();
  assert.match(result.selected,/Calls 99999–100000/);
  console.log(JSON.stringify(result));
}

async function main() {
  const browser = await chromium.launch();
  try {
    for (const rows of [65536,8]) await measure(browser,rows);
    await measureLookup(browser);
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

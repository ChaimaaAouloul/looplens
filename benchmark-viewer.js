"use strict";
const assert = require("node:assert/strict");
const {pathToFileURL} = require("node:url");
const {readFile} = require("node:fs/promises");
const {performance} = require("node:perf_hooks");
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

async function measureNearSuggestion(browser, retries) {
  const page = await browser.newPage({offline:true});
  await page.goto(pathToFileURL("index.html").href);
  const result = await page.evaluate(withRetries => {
    const rows = Array.from({length:100000},(_,index) => {
      const input = withRetries
        ? {path:String(Math.floor(index / 2)),timeout:index % 2 + 1}
        : {path:String(index)};
      return JSON.stringify({role:"assistant",content:[{type:"tool_use",name:"Read",input}]});
    }).join("\n");
    const start = performance.now();
    const parsed = window.parseSession(rows);
    const ready = performance.now();
    const matches = window.nearLoops(parsed);
    const scanned = performance.now();
    show(parsed,false);
    return {
      calls:parsed.calls.length,exact:parsed.loops.length,near:matches.length,
      suggested:!document.getElementById("show-near").hidden,
      parseMs:Math.round(ready-start),scanMs:Math.round(scanned-ready)
    };
  },retries);
  await page.close();
  assert.equal(result.calls,100000);
  assert.equal(result.exact,0);
  assert.equal(result.near,retries ? 50000 : 0);
  assert.equal(result.suggested,retries);
  console.log(JSON.stringify(result));
}

async function measureLookup(browser) {
  const page = await browser.newPage({offline:true});
  await page.goto(pathToFileURL("index.html").href);
  const result = await page.evaluate(async () => {
    const pairs = Array.from({length:50000},(_,index) => {
      const timestamp = index === 49999 ? undefined : "2026-01-01T00:00:00Z";
      const row = JSON.stringify({role:"assistant",timestamp,content:[
        {type:"tool_use",name:"Read",input:{path:"file-" + index}}
      ]}) + "\n";
      return row + row;
    });
    const single = JSON.stringify({role:"assistant",content:[
      {type:"tool_use",name:"Read",input:{path:"unpaired"}}
    ]});
    const file = new File([pairs.join(""),single],"pairs.jsonl");
    const start = performance.now();
    await load(file);
    const field = document.getElementById("source-line");
    field.value = "100000";
    const ready = performance.now();
    field.form.requestSubmit();
    const selected = document.activeElement.textContent;
    const end = performance.now();
    field.value = "1";
    field.form.requestSubmit();
    const jump = document.getElementById("first-gap");
    const beforeJump = performance.now();
    jump.click();
    const gap = document.activeElement.textContent;
    const jumpMs = Math.round(performance.now()-beforeJump);

    const sort = document.getElementById("sort");
    sort.value = "tokens";
    sort.dispatchEvent(new Event("change"));
    const unit = document.getElementById("lookup-unit");
    unit.value = "call";
    unit.dispatchEvent(new Event("change"));
    const feedback = document.getElementById("line-feedback");
    const beforeChecks = performance.now();
    let found = 0;
    for (let i = 1; i <= 100; i++) {
      field.value = String(i * 1000);
      window.locatePosition(false);
      if (feedback.textContent.startsWith("A loop contains that call.")) found++;
    }
    const sortedChecksMs = Math.round(performance.now()-beforeChecks);
    field.form.requestSubmit();
    const sortedSelection = document.activeElement.textContent;
    field.value = "100001";
    const beforeMiss = performance.now();
    field.form.requestSubmit();
    const firstMissMs = Math.round(performance.now()-beforeMiss);
    return {
      bytes:file.size,expectedLoops:pairs.length,selected,gap,
      firstMissMs,missFeedback:feedback.textContent,
      jumpMs,found,sortedChecksMs,sortedSelection,
      importMs:Math.round(ready-start),lookupMs:Math.round(end-ready)
    };
  });
  await page.close();
  assert.equal(result.gap,result.selected);
  assert.equal(result.found,100);
  assert.equal(result.missFeedback,"No loop contains that call.");
  assert.ok(result.sortedSelection.startsWith(result.selected));
  assert.match(result.selected,/Calls 99999–100000/);
  console.log(JSON.stringify(result));
}

async function measureFilter(browser) {
  const page = await browser.newPage({offline:true});
  await page.goto(pathToFileURL("index.html").href);
  const result = await page.evaluate(async () => {
    const count = 2048;
    const padding = "x".repeat(4096);
    const pairs = Array.from({length:count},(_,index) => {
      const tag = index % 2 ? "odd" : "even";
      const path = tag + "-" + index + "/" + padding;
      const row = JSON.stringify({role:"assistant",content:[
        {type:"tool_use",name:"Read",input:{path}}
      ]}) + "\n";
      return row + row;
    });
    const file = new File(pairs,"long-inputs.jsonl");
    const signal = new AbortController().signal;
    const parsed = await parseChunks(decodeUtf8(readFileChunks(file,signal)));
    const start = performance.now();
    show(parsed,false);
    const height = document.body.offsetHeight;
    const rendered = performance.now();
    const search = document.getElementById("search");
    const filters = [];
    for (const query of ["odd-","even-","absent",""]) {
      const before = performance.now();
      search.value = query;
      search.dispatchEvent(new Event("input"));
      const filterHeight = document.body.offsetHeight;
      filters.push({
        query,loops:parsed.filtered.length,height:filterHeight,
        milliseconds:Math.round(performance.now() - before)
      });
    }
    return {bytes:file.size,calls:parsed.calls.length,height,
      renderMs:Math.round(rendered-start),filters};
  });
  await page.close();
  assert.equal(result.calls,4096);
  assert.ok(result.height > 0);
  assert.deepEqual(result.filters.map(filter => filter.loops),[1024,1024,0,2048]);
  console.log(JSON.stringify(result));
}

async function measureTimingFilters(browser) {
  const page = await browser.newPage({offline:true});
  await page.goto(pathToFileURL("index.html").href);
  const result = await page.evaluate(async () => {
    const patterns = [[0,1,2,3], [0,1,null,3], [3,2,1,0], [null,null,null,null]];
    const groups = Array.from({length:25000}, (_,index) => {
      const input = {path:"sample-" + index};
      return patterns[index % patterns.length].map(second => JSON.stringify({
        timestamp:second === null ? undefined : new Date(second * 1000).toISOString(),
        role:"assistant",content:[{type:"tool_use",name:"Read",input}]
      }) + "\n").join("");
    });
    const file = new File([groups.join("")],"timing.jsonl");
    const signal = new AbortController().signal;
    const parsed = await parseChunks(decodeUtf8(readFileChunks(file,signal)));
    show(parsed,false);
    const timing = document.getElementById("timing");
    const filters = [];
    for (const value of ["measured","partial","none","missing","reversed","unavailable",""]) {
      const start = performance.now();
      timing.value = value;
      timing.dispatchEvent(new Event("change"));
      const height = document.body.offsetHeight;
      filters.push({value,loops:parsed.filtered.length,height,
        milliseconds:Math.round(performance.now() - start)});
    }
    return {calls:parsed.calls.length,filters};
  });
  await page.close();
  assert.equal(result.calls,100000);
  assert.deepEqual(result.filters.map(filter => filter.loops),
    [6250,6250,12500,12500,6250,18750,25000]);
  console.log(JSON.stringify(result));
}

async function measureAliasSearch(browser, near) {
  const page = await browser.newPage({offline:true});
  await page.goto(pathToFileURL("index.html").href);
  const result = await page.evaluate(includeNear => {
    const count = 100000;
    const rows = Array.from({length:count}, (_,index) => {
      const alias = index % 2 ? "alt_view" : "legacy_view";
      return JSON.stringify({type:"tool.execution_start",data:{
        toolCallId:String(index),toolName:index === count - 1 ? "last_view" : alias,
        mcpToolName:"view",mcpServerName:"workspace",arguments:{path:"a"}
      }});
    });
    const parsed = window.parseSession(rows.join("\n"));
    show(parsed,false);
    const toggle = document.querySelector("#near");
    if (toggle.checked !== includeNear) toggle.click();
    const search = document.querySelector("#search");
    function check(query, expected) {
      search.value = query;
      search.dispatchEvent(new Event("input"));
      if (document.querySelectorAll("#list button").length !== expected) {
        throw new Error("Unexpected result count for " + query);
      }
    }
    const start = performance.now();
    check("missing",0);
    const ready = performance.now();
    for (let i = 0; i < 100; i++) check("missing" + i,0);
    const end = performance.now();
    check("last_view",1);
    check("alt_view",1);
    return {near:toggle.checked,calls:parsed.calls.length,loops:parsed.loops.length,
      firstAliasMissMs:Math.round(ready-start),cachedAliasMissesMs:Math.round(end-ready)};
  },near);
  await page.close();
  assert.equal(result.near,near);
  assert.equal(result.calls,100000);
  assert.equal(result.loops,1);
  console.log(JSON.stringify(result));
}

async function measureComparisonExport(browser) {
  const page = await browser.newPage({offline:true});
  await page.goto(pathToFileURL("index.html").href);
  async function importPairs(selector, pairs) {
    const rows = Array.from({length:pairs},(_,index) => {
      const row = JSON.stringify({role:"assistant",content:[
        {type:"tool_use",name:"Read",input:{path:"sample-" + index}}
      ]}) + "\n";
      return row + row;
    });
    await page.locator(selector).setInputFiles({
      name:"pairs.jsonl",mimeType:"application/json",buffer:Buffer.from(rows.join(""))
    });
  }
  await importPairs("#file",50000);
  await page.locator("#total").filter({hasText:"100000"}).waitFor();
  await importPairs("#baseline",25000);
  await page.locator("#comparison").filter({hasText:"50000 calls"}).waitFor();

  const pending = page.waitForEvent("download");
  const start = performance.now();
  await page.locator("#save-loops").click();
  const path = await (await pending).path();
  const exportMs = Math.round(performance.now() - start);
  const bytes = await readFile(path);
  const {session,baseline,repeatDelta} = JSON.parse(bytes);
  assert.equal(session.loopDetails.length,50000);
  assert.equal(baseline.loopDetails.length,25000);
  assert.equal(repeatDelta,25000);
  console.log(JSON.stringify({calls:session.calls,baselineCalls:baseline.calls,bytes:bytes.length,exportMs}));
  await page.close();
}

async function main() {
  const browser = await chromium.launch();
  try {
    for (const rows of [65536,8]) await measure(browser,rows);
    for (const retries of [false,true]) await measureNearSuggestion(browser,retries);
    await measureLookup(browser);
    await measureFilter(browser);
    for (const near of [false,true]) await measureAliasSearch(browser,near);
    await measureTimingFilters(browser);
    await measureComparisonExport(browser);
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

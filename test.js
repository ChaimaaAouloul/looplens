const test = require("node:test");
const assert = require("node:assert/strict");
const { parseSession, findLoops } = require("./analyze");
const lines = (...rows) => rows.map(row => JSON.stringify(row)).join("\n");
const claude = (id, input) => ({ type:"assistant", message:{ content:[{ type:"tool_use", id, name:"Read", input }] } });
const codex = payload => ({ type:"response_item", payload });

test("Claude normalizes key order, ignores duplicate ids and respects prompts", () => {
  const first = claude("1", { file_path:"a", offset:1 });
  const result = parseSession(lines(first, first, { type:"user", message:{ content:[{type:"tool_result"}] } },
    claude("2", { offset:1, file_path:"a" }), { type:"user", message:{ content:"again" } },
    claude("3", first.message.content[0].input)));
  assert.equal(result.calls.length, 3);
  assert.deepEqual(result.loops, [{ start:0, width:1, count:2, length:2 }]);
});

test("SSE framing explains how to recover JSONL without exposing fields or joining calls", () => {
  const before = claude("a",{path:"data: example"});
  const after = claude("b",{path:"data: example"});
  const input = [lines(before),"event: private-marker","data:"+lines(after),"","data: [DONE]",lines(after)];
  const result = parseSession(input.join("\r\n"));
  assert.equal(result.calls.length,2);
  assert.deepEqual(result.loops,[]);
  assert.deepEqual([...result.malformedReasons.keys()],[2,3,5]);
  for (const reason of result.malformedReasons.values()) {
    assert.match(reason,/without SSE framing/);
    assert.doesNotMatch(reason,/private-marker|example|DONE/);
  }
});

test("quoted events break sequences and leave nested tool argument strings intact on retry", () => {
  const call = id => codex({type:"function_call",call_id:id,name:"read",arguments:'{"path":"file"}'});
  const result = parseSession(lines(call("a"), JSON.stringify(call("b")), call("b"), call("c")));
  assert.match(result.malformedReasons.get(2),/JSON string detected/);
  assert.equal(result.calls.length,3);
  assert.deepEqual(result.loops,[{start:1,width:1,count:2,length:2}]);
});

test("top-level arrays explain JSONL layout and break sequences without consuming nested IDs", () => {
  const first = claude("a",{});
  const second = claude("b",{});
  const result = parseSession(lines(first,[second],second));
  assert.equal(result.calls.length,2);
  assert.deepEqual(result.loops,[]);
  assert.match(result.malformedReasons.get(2),/one event object per line/);
  assert.throws(() => parseSession(JSON.stringify([first],null,2)), {
    firstMalformedLine:1, firstMalformedReason:/Array bracket/
  });
  assert.equal(parseSession(lines(first,second)).loops.length,1);
});

test("CLI failures identify the input role and emit no partial JSON", () => {
  const {spawnSync} = require("node:child_process");
  const options = {encoding:"utf8"};
  const directory = spawnSync(process.execPath,["cli.js","--json","examples"],options);
  assert.equal(directory.status,1);
  assert.match(directory.stderr,/^session: /);
  assert.equal(directory.stdout,"");

  const missing = spawnSync(process.execPath,["cli.js","--json","examples/claude-code.jsonl","examples/missing.jsonl"],options);
  assert.equal(missing.status,1);
  assert.equal(missing.stderr,"baseline: ENOENT\n");
  assert.equal(missing.stdout,"");
});

test("CLI identifies up to 20 malformed lines when no calls survive without echoing input", () => {
  const {spawnSync} = require("node:child_process");
  for (const [role,args] of [["session",["--json","-"]],["baseline",["--loops","examples/codex.jsonl","-"]]]) {
    const result = spawnSync(process.execPath,["cli.js",...args],{encoding:"utf8",input:"{}\n\n{private text\nnull"});
    assert.equal(result.status,1);
    assert.equal(result.stdout,"");
    assert.equal(result.stderr,role + ": No supported tool calls found. Choose a supported session JSONL file. Line 3: Invalid JSON line.\n" +
      "Skipped line 4 (" + role + "): Invalid event or tool fields\n");
    const many = spawnSync(process.execPath,["cli.js",...args],{encoding:"utf8",input:"private text\n".repeat(21)});
    assert.equal(many.status,1);
    assert.equal(many.stdout,"");
    assert.equal(many.stderr.match(/Skipped line /g).length,19);
    assert.ok(many.stderr.endsWith("Not shown (" + role + "): 1 additional malformed line\n"));
    assert.doesNotMatch(many.stderr,/private text|Skipped line 21/);
  }
});

test("CLI text reports separate first errors for recovered sessions and baselines", () => {
  const {spawnSync} = require("node:child_process");
  const input = lines(codex({type:"function_call",name:"read",arguments:"private text"}),null,
    claude("a",{}));
  for (const flags of [[],["--near","--strict"]]) {
    const result = spawnSync(process.execPath,["cli.js",...flags,"-","examples/malformed-recovery.jsonl"],
      {input,encoding:"utf8"});
    assert.equal(result.status,flags.includes("--strict") ? 3 : 0);
    assert.match(result.stdout,/First error \(session\): Invalid JSON in tool arguments/);
    assert.match(result.stdout,/Skipped line 2 \(session\): Invalid event or tool fields/);
    assert.doesNotMatch(result.stdout,/Skipped line 1 |Not shown/);
    assert.match(result.stdout,/First error \(baseline\): Invalid JSON line/);
    assert.doesNotMatch(result.stdout + result.stderr,/private text/);
  }
});

test("CLI text limits baseline error details to the first 20 skipped records", () => {
  const {spawnSync} = require("node:child_process");
  const input = "private text\n" + "\nnull\n".repeat(20) + lines(claude("a",{}));
  const result = spawnSync(process.execPath,["cli.js","examples/codex.jsonl","-"],{input,encoding:"utf8"});
  assert.equal(result.status,0);
  assert.equal(result.stderr,"");
  assert.equal(result.stdout.match(/Skipped line /g).length,19);
  assert.match(result.stdout,/Skipped line 39 \(baseline\): Invalid event or tool fields/);
  assert.match(result.stdout,/Not shown \(baseline\): 1 additional malformed line\n/);
  assert.doesNotMatch(result.stdout,/private text|Skipped line 41|First error \(session\)/);
});

test("Claude image and document prompts separate repetitions", () => {
  for (const type of ["image","document"]) {
    const prompt = {type:"user",message:{content:[{type,source:{type:"url",url:"https://example.invalid/attachment"}}]}};
    const result = parseSession(lines(claude("1",{}),prompt,claude("2",{})));
    assert.equal(result.calls.length,2);
    assert.deepEqual(result.loops,[]);
    assert.deepEqual(findLoops(result.calls,true),[]);
  }
});

test("the downloadable session samples match the guide", () => {
  const {readFileSync} = require("node:fs");
  const {summarize} = require("./analyze");
  for (const [file, source, total, repeats = 2] of [["claude-code", "Claude Code", 5], ["codex", "Codex", 3], ["gemini-cli", "Gemini CLI", 4], ["copilot-sdk", "GitHub Copilot", 4],
    ["anthropic-mcp", "Anthropic Messages", 3, 1],
    ["copilot-mcp", "GitHub Copilot", 3, 1],
    ["openai-mcp", "OpenAI Responses", 2, 1],
    ["openai-shell", "OpenAI Responses", 3, 1],
    ["openai-realtime", "OpenAI Responses", 3, 1],
    ["chat-choices", "OpenAI Chat", 3, 1],
    ["openai-chat", "OpenAI Chat", 2, 1], ["openai-responses", "OpenAI Responses", 3], ["anthropic-messages", "Anthropic Messages", 4]]) {
    const {calls, loops, malformed} = parseSession(readFileSync(`examples/${file}.jsonl`, "utf8"));
    assert.equal(malformed, 0);
    assert.ok(calls.every(call => call.source === source));
    const result = summarize(calls, loops);
    assert.deepEqual([result.calls, result.loops, result.repeats], [total, 1, repeats]);
  }
});

test("Codex detects complete cycles and preserves a partial tail", () => {
  const run = codex({ type:"function_call", name:"exec_command", arguments:'{"cmd":"test"}' });
  const patch = codex({ type:"custom_tool_call", name:"apply_patch", input:"patch" });
  const result = parseSession(lines(run, patch, run, patch, run, patch, run));
  assert.equal(result.calls[0].label, "test");
  assert.deepEqual(result.loops, [{ start:0, width:2, count:3, length:6 }]);
});

test("Codex response items keep namespaces and count only completed calls", () => {
  const call = (namespace,status) => codex({type:"function_call",name:"read",namespace,status,arguments:"{}"});
  const result = parseSession(lines(call("files"),call("docs","in_progress"),call("docs"),call("docs","completed")));
  assert.deepEqual(result.calls.map(call => call.name),["files.read","docs.read","docs.read"]);
  assert.deepEqual(result.loops,[{start:1,width:1,count:2,length:2}]);
  assert.deepEqual(findLoops(result.calls,true),result.loops);
});

test("Codex keeps custom calls distinct from same-name function calls", () => {
  const run = codex({type:"function_call", name:"example", arguments:'"value"'});
  const custom = codex({type:"custom_tool_call", name:"example", input:"value"});
  const result = parseSession(lines(run,custom,run,custom));
  const expected = [{start:0,width:2,count:2,length:4}];
  assert.deepEqual(result.loops,expected);
  assert.deepEqual(findLoops(result.calls,true),expected);
});

test("invalid encoded arguments cannot match a JSON string with the same text", () => {
  const run = (call_id,args) => codex({type:"function_call",name:"read",call_id,arguments:args});
  const result = parseSession(lines(run("a",'"demo"'),run("b","demo"),run("b",'"demo"')));
  assert.equal(result.malformed,1);
  assert.equal(result.firstMalformedLine,2);
  assert.equal(result.calls.length,2);
  assert.deepEqual(result.loops,[]);
  assert.deepEqual(findLoops(result.calls,true),[]);
});

test("malformed lines break runs and unsupported sessions fail clearly", () => {
  const row = lines(claude(null, {}));
  const result = parseSession(row + "\n{\n" + row);
  assert.equal(result.malformed, 1);
  assert.deepEqual(result.loops, []);
  assert.throws(() => parseSession("{}"), /No supported/);
});

test("same tool with changed arguments is distinct", () => {
  assert.deepEqual(parseSession(lines(claude("a", {offset:1}), claude("b", {offset:2}))).loops, []);
  assert.equal(findLoops(Array(100000).fill({key:1}))[0].count, 100000);
});

test("identical calls use the same searchable argument text regardless of key order", () => {
  const {calls,loops} = parseSession(lines(claude("a",{z:1,a:2}),claude("b",{a:2,z:1})));
  assert.equal(loops.length,1);
  assert.deepEqual(calls.map(call => call.label),['{"a":2,"z":1}','{"a":2,"z":1}']);
});

test("Gemini CLI stream events retain tool inputs, session IDs and prompt boundaries", () => {
  const init = session_id => ({type:"init", session_id, model:"gemini-example"});
  const message = (role, content) => ({type:"message", role, content});
  const tool = (tool_id, second) => ({
    type:"tool_use", tool_id, tool_name:"read_file", parameters:{file_path:"src/example.ts"},
    timestamp:`2026-01-01T00:00:0${second}Z`
  });
  const first = tool("a", 1);
  const {calls, loops, malformed} = parseSession(lines(
    init("one"), message("user", "Read the example"), first, first,
    {type:"tool_result", tool_id:"a", status:"success", output:"example"},
    message("assistant", "Reading again"), tool("b", 2),
    message("user", "Try again"), tool("c", 3), init("two"), tool("a", 4)
  ));
  assert.equal(malformed, 0);
  assert.deepEqual(loops, [{start:0, width:1, count:2, length:2}]);
  assert.equal(calls.length, 4);
  assert.equal(calls[0].source, "Gemini CLI");
  assert.equal(calls[0].label, "src/example.ts");
  assert.equal(calls[1].timestamp - calls[0].timestamp, 1000);
});

test("Codex metadata and event_msg prompts separate sessions and turns", () => {
  const meta = id => ({type:"session_meta", payload:{id}});
  const run = id => codex({type:"function_call", call_id:id, name:"exec_command", arguments:'{"cmd":"pwd"}'});
  const rows = lines(meta("a"), run("one"), {type:"event_msg", payload:{type:"user_message"}},
    run("two"), meta("b"), run("one"), run("two"));
  const result = parseSession("\uFEFF" + rows.replaceAll("\n", "\r\n"));
  assert.equal(result.calls.length, 4);
  assert.deepEqual(result.loops, [{start:2, width:1, count:2, length:2}]);
});

test("Codex image-only prompts split runs while image tool output stays in the turn", () => {
  const image = {type:"input_image",image_url:"https://example.invalid/chart.png"};
  const run = call_id => codex({type:"function_call",name:"read",arguments:"{}",call_id});
  const result = parseSession(lines(
    run("a"),codex({type:"function_call_output",call_id:"a",output:[image]}),run("b"),
    codex({type:"message",role:"user",content:[image]}),run("c")
  ));
  assert.equal(result.calls.length,3);
  assert.deepEqual(result.loops,[{start:0,width:1,count:2,length:2}]);
  assert.deepEqual(findLoops(result.calls,true),result.loops);
});

test("Gemini CLI counts separate timestamped calls without IDs", () => {
  const tool = {
    type:"tool_use",tool_name:"read_file",parameters:{file_path:"demo.txt"},
    timestamp:"2026-01-01T00:00:01Z"
  };
  const identified = {...tool,tool_id:"read-1"};
  const result = parseSession(lines(tool,tool,identified,identified,{...tool,timestamp:undefined}));
  assert.equal(result.calls.length,3);
  assert.deepEqual(result.loops,[{start:0,width:1,count:3,length:3}]);
});

test("Gemini calls without an ID or valid timestamp interrupt both matching modes", () => {
  const tool = {type:"tool_use",tool_name:"read_file",parameters:{}};
  for (const timestamp of [undefined, null, "invalid"]) {
    for (const tool_id of [undefined, null]) {
      const result = parseSession(lines(
        {...tool,tool_id:"a"}, {...tool,tool_id,timestamp}, {...tool,tool_id:"b"}
      ));
      assert.deepEqual(result.diagnostics.malformedLines,[2]);
      assert.equal(result.firstMalformedReason,"Gemini call requires tool_id or a valid timestamp");
      assert.deepEqual(result.calls.map(call => call.lineNumber),[1,3]);
      assert.deepEqual(result.loops,[]);
      assert.deepEqual(findLoops(result.calls,true),[]);
    }
  }
});

test("malformed Gemini IDs break loops with and without timestamps", () => {
  const tool = (tool_id,timestamp) => ({type:"tool_use",tool_id,timestamp,tool_name:"read",parameters:{}});
  const time = "2026-01-01T00:00:01Z";
  for (const id of [""," ",0,[],{}]) {
    const result = parseSession(lines(tool("a"),tool(id),tool(id,time),tool(null,time),tool(undefined,time)));
    assert.deepEqual(result.diagnostics.malformedLines,[2,3]);
    for (const line of [2,3]) {
      assert.equal(result.malformedReasons.get(line),"Invalid Gemini tool_id: expected a nonblank string");
    }
    assert.equal(result.diagnostics.duplicateCalls,0);
    assert.deepEqual(result.calls.map(call => call.lineNumber),[1,4,5]);
    assert.deepEqual(result.loops,[{start:1,width:1,count:2,length:2}]);
    assert.deepEqual(findLoops(result.calls,true),result.loops);
  }
});

test("incomplete Gemini tool invocations break loops and empty parameter objects remain valid", () => {
  const call = (tool_id,parameters) => ({type:"tool_use",tool_id,tool_name:"list_files",parameters});
  const result = parseSession(lines(
    call("first",{}), call("missing"), call("null",null), call("array",[]), call("encoded","{}"),
    call("missing",{}), call("last",{})
  ));
  assert.equal(result.firstMalformedLine,2);
  assert.equal(result.malformed,4);
  for (const line of [2,3,4]) {
    assert.equal(result.malformedReasons.get(line),"Gemini parameters must be a JSON object");
  }
  assert.equal(result.malformedReasons.get(5),"The Gemini parameters field contains a string. Supply a JSON object without surrounding quotes");
  assert.deepEqual(result.calls.map(call => call.lineNumber),[1,6,7]);
  assert.deepEqual(result.loops,[{start:1,width:1,count:2,length:2}]);
  assert.deepEqual(findLoops(result.calls,true),result.loops);
});

test("Claude sessions can reuse ids, with multiple calls per assistant message", () => {
  const row = claude("a", {file_path:"é.ts"});
  row.message.content.unshift({type:"text", text:"Synthetic example"});
  row.message.content.push(...claude("b", {file_path:"é.ts"}).message.content);
  const result = parseSession(lines({...row,sessionId:"1"}, {...row,sessionId:"2"}));
  assert.deepEqual(result.loops.map(item => item.start), [0,2]);
});

test("overflowing numbers never collapse into null in argument signatures", () => {
  const valid = lines(claude(null,{offset:null}));
  const overflow = valid.replace('"offset":null','"offset":1e400');
  const result = parseSession([valid,overflow,valid].join("\n"));
  assert.equal(result.calls.length,2);
  assert.equal(result.firstMalformedLine,2);
  assert.deepEqual(result.loops,[]);
});

test("extreme nesting and non-event JSON are skipped without joining adjacent calls", () => {
  const nested = JSON.stringify(claude("deep", "placeholder"))
    .replace('"placeholder"', "[".repeat(20000) + "]".repeat(20000));
  const row = JSON.stringify(claude(null, {}));
  const result = parseSession([row,nested,"null","[]","42",row].join("\n"));
  assert.equal(result.malformed, 4);
  assert.deepEqual(result.loops, []);
});

test("stream handles 100 MiB of generated tool outputs and split Unicode records", async () => {
  const {parseChunks} = require("./analyze");
  async function* chunks() {
    const output = lines(codex({type:"function_call_output", output:"x".repeat(1024*1024)}));
    for (let index = 0; index < 100; index++) yield output + "\n";
    yield* lines(claude("a",{path:"雪"}),claude("b",{path:"雪"}));
  }
  const result = await parseChunks(chunks());
  assert.equal(result.calls[0].label,"雪");
  assert.equal(result.loops[0].count,2);
  assert.equal(await parseChunks(chunks(), () => false),null);
});

test("near matches preserve whitespace in multiline shell commands", () => {
  const run = cmd => codex({type:"function_call", name:"exec_command", arguments:{cmd}});
  const command = "cat <<EOF\nexample\nEOF";
  const {calls} = parseSession(lines(run(command),run(command + " "),run(command),run(command + " ")));
  assert.deepEqual(findLoops(calls,true),[{start:0,width:2,count:2,length:4}]);
});

test("relaxed matches preserve command content, file paths and user turns", () => {
  const command = (cmd,timeout) => codex({type:"function_call", name:"exec_command", arguments:{cmd,timeout}});
  const {calls,loops} = parseSession(lines(command(" ls ",1), command("ls",2),
    command("ls a",1), claude("a",{path:"a"}), claude("b",{path:"b"})));
  assert.equal(loops.length,0);
  assert.deepEqual(findLoops(calls,true), [{start:0,width:1,count:2,length:2}]);
});

test("stream decoding keeps split UTF-8 and rejects incomplete characters at EOF", async () => {
  const {parseChunks,decodeUtf8} = require("./analyze");
  const bytes = Buffer.from(lines(claude("a",{path:"雪.ts"})));
  const split = bytes.indexOf("雪") + 1;
  const result = await parseChunks(decodeUtf8([bytes.subarray(0,split),bytes.subarray(split)]));
  assert.equal(result.calls[0].label,"雪.ts");
  for (const character of ["é","雪","📄"]) {
    const encoded = Buffer.from(character);
    for (let end = 1; end < encoded.length; end++) {
      const partial = encoded.subarray(0,end);
      await assert.rejects(parseChunks(decodeUtf8([bytes,partial])), /file ends mid-character/);
      await assert.rejects(parseChunks(decodeUtf8([bytes,partial,Buffer.from("\n")])), /Choose a UTF-8 JSONL file/);
    }
  }
  const {spawnSync} = require("node:child_process");
  const cli = spawnSync(process.execPath,["cli.js","-"],{input:Buffer.concat([bytes,Buffer.from([0xff])])});
  assert.equal(cli.status,1);
  assert.match(cli.stderr.toString(),/Invalid UTF-8/);
});

test("split ZIP signatures identify regular and empty archives while preserving plain PK text", async () => {
  const {decodeUtf8,parseChunks} = require("./analyze");
  for (const [signature,expected] of [
    [[80,75,3,4], /ZIP archive detected/],
    [[80,75,5,6], /ZIP archive appears empty/]
  ]) {
    const chunks = signature.map(byte => Buffer.from([byte]));
    await assert.rejects(parseChunks(decodeUtf8(chunks)),expected);
  }
  let text = "";
  for await (const chunk of decodeUtf8([Buffer.from("PK"),Buffer.from("雪")])) text += chunk;
  assert.equal(text,"PK雪");
});

test("a split gzip header suggests local decompression only at the start of a file", async () => {
  const {decodeUtf8,parseChunks} = require("./analyze");
  const compressed = require("node:zlib").gzipSync("private-marker");
  const chunks = Array.from(compressed,b => Buffer.from([b]));
  await assert.rejects(parseChunks(decodeUtf8(chunks)),/^Error: Gzip header detected\. Decompress the file locally and choose the extracted JSONL file\.$/);
  await assert.rejects(parseChunks(decodeUtf8([Buffer.from("{}\n"),compressed])),/Invalid UTF-8/);
});

test("UTF-16 and UTF-32 byte order marks survive stream boundaries in either byte order", async () => {
  const {decodeUtf8,parseChunks} = require("./analyze");
  for (const [encoding,mark] of [
    ["UTF-16",[255,254]], ["UTF-16",[254,255]],
    ["UTF-32",[255,254,0,0]], ["UTF-32",[0,0,254,255]]
  ]) {
    const expected = new RegExp(encoding + " byte order mark detected");
    const bytes = Buffer.from([...mark,123,0,125,0]);
    await assert.rejects(parseChunks(decodeUtf8([Buffer.from(mark)])),expected);
    await assert.rejects(parseChunks(decodeUtf8(Array.from(bytes,b => Buffer.from([b])))),expected);
    for (let split = 0; split <= 4; split++) {
      await assert.rejects(parseChunks(decodeUtf8([bytes.subarray(0,split),bytes.subarray(split)])),expected);
    }
  }
  const embedded = [Buffer.from("{}\n"),Buffer.from([255,254,0,0])];
  await assert.rejects(parseChunks(decodeUtf8(embedded)), /Choose a UTF-8 JSONL file/);
});

test("a cancelled final read discards even a complete unterminated event", async () => {
  const {parseChunks} = require("./analyze");
  let active = true;
  async function* lastChunk() {
    yield lines(claude("last", {path:"example.ts"}));
    active = false;
  }
  assert.equal(await parseChunks(lastChunk(), () => active), null);
});

test("estimates count repeated argument text and only complete monotonic intervals", () => {
  const {summarize} = require("./analyze");
  const row = timestamp => ({...claude(null,{path:"a"}),timestamp});
  const {calls,loops} = parseSession(lines(row("2025-01-01T00:00:00Z"),row("2025-01-01T00:00:04Z")));
  assert.deepEqual(summarize(calls,loops),{calls:2,loops:1,repeats:1,tokens:3,seconds:4});
  assert.equal(summarize(calls.reverse(),loops).seconds,null);
});

test("CLI handles stdin, comparison, malformed input and private argument text", () => {
  const {spawnSync} = require("node:child_process");
  const run = (input,...args) => spawnSync(process.execPath,["cli.js",...args],{input,encoding:"utf8"});
  const input = lines(claude(null,{path:"secret.txt"}),claude(null,{path:"secret.txt"}));
  const json = run(input,"--json","-");
  assert.match(run(input,"-").stdout,/Matching mode: exact/);
  assert.match(run(input,"--near","-").stdout,/Matching mode: near/);
  assert.match(run(input,"-").stdout,/Repeat rate: 50%/);
  assert.equal(json.status,0);
  assert.equal(JSON.parse(json.stdout).session.repeats,1);
  assert.equal(json.stdout.includes("secret"),false);
  assert.equal(JSON.parse(json.stdout).session.loopDetails,undefined);
  const detailed = run("\r\n" + input.replace("\n","\r\n{}\r\n"),"--loops","-").stdout;
  assert.equal(detailed.includes("secret"),false);
  assert.equal(JSON.parse(detailed).session.matchingMode,"exact");
  const mixed = run(lines({...claude(null,{}),sessionId:"private-session"},codex({
    type:"function_call",name:"Read",arguments:"{}"
  }),claude(null,{})), "--loops","-");
  assert.equal(mixed.status,0);
  assert.deepEqual(JSON.parse(mixed.stdout).session.sources,["Claude Code","Codex"]);
  assert.equal(mixed.stdout.includes("private-session"),false);
  assert.equal(JSON.parse(detailed).session.totalArgumentTokens,12);
  assert.equal(JSON.parse(detailed).session.repeatedArgumentTokenShare,0.5);
  const noArgs = lines(claude(null,undefined),claude(null,undefined));
  const noTokens = JSON.parse(run(noArgs,"--loops","-").stdout).session;
  assert.equal(noTokens.totalArgumentTokens,0);
  assert.equal(noTokens.repeatedArgumentTokenShare,null);
  assert.deepEqual(JSON.parse(detailed).session.categories,{Read:2,Search:0,Edit:0,Run:0,Other:0});
  assert.equal(JSON.parse(run(input,"--near","--loops","-").stdout).session.matchingMode,"near");
  assert.deepEqual(JSON.parse(detailed).session.loopDetails,[{
    sources:["Claude Code"],exactRepeats:1,changedRepeats:0,firstCall:1,firstRepeatCall:2,lastCall:2,firstLine:2,lastLine:4,firstPassLines:[2],firstRepeatLine:4,firstUntimedRepeatCall:2,firstUntimedRepeatLine:4,width:1,passes:2,repeats:1,tokens:6,seconds:null,timingIssues:["missing"],timedIntervals:0
  }]);
  assert.equal(JSON.parse(json.stdout).session.firstMalformedLine,null);
  const broken = input + "\r\n\r\n{private\n{";
  const report = run(broken,"--json","-").stdout;
  assert.equal(JSON.parse(report).session.firstMalformedLine,4);
  assert.equal(report.includes("private"),false);
  assert.match(run(broken,"-").stdout,/2 malformed lines \(first at line 4\)/);
  assert.equal(run("{","-").status,1);
  assert.equal(run(input,"-","-").status,1);
  const fs = require("node:fs");
  const dir = fs.mkdtempSync("fixture-");
  try {
    const path = dir + "/baseline.jsonl";
    fs.writeFileSync(path,lines(claude(null,{})));
    const comparison = JSON.parse(run(input,"--json","-",path).stdout);
    assert.equal(comparison.repeatDelta,1);
    assert.equal(comparison.secondsDelta,null);
    assert.equal(comparison.tokenDelta,6);
    assert.equal(comparison.session.repeatRate,0.5);
    assert.equal(comparison.baseline.repeatRate,0);
    assert.equal(comparison.repeatRateDeltaPoints,undefined);
    assert.ok(run(input,"-",path).stdout.includes("Repeat rate change: +50 percentage points"));
    assert.ok(run(input,path,"-").stdout.includes("Repeat rate change: -50 percentage points"));
    assert.ok(run(input,path,path).stdout.includes("Repeat rate change: 0 percentage points"));
    assert.equal(JSON.parse(run(input,"--loops","-",path).stdout).repeatRateDeltaPoints,50);
    assert.equal(JSON.parse(run(input,"--loops",path,"-").stdout).repeatRateDeltaPoints,-50);
  } finally {
    fs.rmSync(dir,{recursive:true});
  }
  const help = run(input,"--help");
  assert.equal(help.status,0);
  assert.match(help.stdout,/standard input/);
  assert.match(help.stdout,/current count minus the baseline count/);
  assert.match(help.stdout,/UTF-16 code units by four and rounding up/);
});

test("completed Chat tool choices require assistant messages while partial choices stay ignored", () => {
  const read = id => ({role:"assistant",tool_calls:[{type:"function",id,function:{name:"read",arguments:"{}"}}]});
  const completion = (finish_reason,message) => ({object:"chat.completion",choices:[{finish_reason,message}]});
  for (const finish of ["tool_calls","function_call"]) {
    for (const message of [undefined,null,{}, {role:"tool"}]) {
      const result = parseSession(lines(read("a"),completion(finish,message),read("b")));
      assert.equal(result.firstMalformedReason,"Missing assistant message in Chat tool choice");
      assert.deepEqual(result.diagnostics.malformedLines,[2]);
      assert.deepEqual(result.loops,[]);
      assert.deepEqual(findLoops(result.calls,true),[]);
    }
  }
  const partial = parseSession(lines(read("a"),completion("length"),read("b")));
  assert.equal(partial.malformed,0);
  assert.equal(partial.loops.length,1);
});

test("a Chat tool finish without a call interrupts repeats and releases sibling choice IDs", () => {
  const read = id => ({role:"assistant",tool_calls:[{type:"function",id,function:{name:"read",arguments:"{}"}}]});
  const choice = (message,index) => ({finish_reason:"tool_calls",message,index});
  const response = (...choices) => ({object:"chat.completion",id:"chat",choices});
  const first = choice(read("a"),0);
  const corrected = response(first,choice(read("b"),1));
  for (const finish_reason of ["tool_calls","function_call"]) {
    for (const tool_calls of [undefined,null,[]]) {
      const empty = {finish_reason,index:1,message:{role:"assistant",tool_calls,function_call:null}};
      const result = parseSession(lines(read("before"),response(empty),read("after"),
        response(first,empty),corrected));
      assert.equal(result.malformedReasons.get(4),"Missing tool call in Chat assistant message");
      assert.deepEqual(result.diagnostics.malformedLines,[2,4]);
      assert.deepEqual(result.calls.map(call => call.lineNumber),[1,3,5,5]);
      assert.equal(result.diagnostics.duplicateCalls,0);
      assert.deepEqual(result.loops,[]);
      assert.deepEqual(findLoops(result.calls,true),[]);
    }
  }
});

test("Chat completion envelopes isolate alternative choices and ignore partial events", () => {
  const choice = id => ({
    finish_reason:"tool_calls",message:{role:"assistant",tool_calls:[
      {id,type:"function",function:{name:"read",arguments:'{"path":"a"}'}}
    ]}
  });
  const completion = (...choices) => ({object:"chat.completion",choices});
  const result = parseSession(lines(
    completion(choice("a")),choice("a").message,completion(choice("b")),
    completion(choice("c"),choice("d")),completion(choice("e")),
    completion({...choice("f"),finish_reason:"length"}),
    {object:"chat.completion.chunk",choices:[choice("g")]}
  ));
  assert.equal(result.calls.length,5);
  assert.deepEqual(result.loops,[{start:0,width:1,count:2,length:2}]);
  assert.deepEqual(findLoops(result.calls,true),result.loops);
});

test("OpenAI Chat and Anthropic message streams keep tool results inside the turn", () => {
  const openAI = id => ({role:"assistant", tool_calls:[
    {type:"function",id,function:{name:"read",arguments:'{"path":"README.md"}'}}
  ]});
  const anthropic = id => ({role:"assistant",content:claude(id,{path:"README.md"}).message.content});
  const result = parseSession(lines(openAI("a"), {role:"tool",content:"ok"},openAI("b"),
    {role:"user",content:"Retry"},openAI("c"),anthropic("a"),
    {role:"user",content:[{type:"tool_result"}]},anthropic("b")));
  assert.deepEqual(result.loops.map(loop => loop.start), [0,3]);
  assert.equal(result.calls[0].label,"README.md");
  assert.equal(result.calls[3].source,"Anthropic Messages");
});

test("a rejected multi-call event does not consume identifiers from a retry", () => {
  const event = claude("retry", {path:"a"});
  event.message.content.push(...claude("bad","placeholder").message.content);
  const malformed = JSON.stringify(event).replace('"placeholder"', "[".repeat(20000) + "]".repeat(20000));
  const result = parseSession(malformed + "\n" + lines(claude("retry",{path:"a"}),claude("next",{path:"a"})));
  assert.equal(result.malformed,1);
  assert.equal(result.calls.length,2);
  assert.equal(result.loops[0].count,2);
});

test("rolling signatures keep all 12 positions including duplicate keys across wraps", () => {
  const block = Array.from({length:12},(_,i) => claude(null,{path:i === 10 ? "0" : String(i)}));
  const {calls,loops} = parseSession(lines(...block,...block,...block));
  assert.deepEqual(loops,[{start:0,width:12,count:3,length:36}]);
  assert.deepEqual(findLoops(calls,true),loops);
});

test("generated streams agree with a full-history block comparison", () => {
  // Reference uses complete block slices, independent of the rolling key window.
  function reference(values) {
    const loops = [];
    let start = 0;
    while (start < values.length) {
      let best;
      for (let width = 1; width <= 12; width++) {
        const pattern = values.slice(start,start+width);
        if (pattern.length !== width) break;
        let count = 1;
        while (pattern.every((value,i) => values[start + count*width + i] === value)) count++;
        const length = width * count;
        if (count > 1 && length > (best?.length ?? 0)) best = {start,width,count,length};
      }
      if (best) loops.push(best);
      start += best?.length ?? 1;
    }
    return loops;
  }

  let state = 123;
  function random(n) {
    state = (Math.imul(state,1664525) + 1013904223) >>> 0;
    return Math.floor(state / 4294967296 * n);
  }
  for (let trial = 0; trial < 100; trial++) {
    const values = [];
    for (let group = 0; group < 12; group++) {
      const block = Array.from({length:1 + random(14)}, () => random(6));
      const copies = 1 + random(4);
      for (let j = 0; j < copies; j++) values.push(...block);
    }
    const result = parseSession(lines(...values.map(path => claude(null,{path}))));
    assert.deepEqual(result.loops,reference(values),"trial " + trial);
    assert.deepEqual(findLoops(result.calls,true),reference(values),"near trial " + trial);
  }
});

test("a large single result spans chunks without dropping the next call", async () => {
  const {parseChunks} = require("./analyze");
  async function* chunks() {
    yield '{"result":"';
    for (let i = 0; i < 512; i++) yield "x".repeat(65536);
    yield '"}\r';
    yield "\n" + lines(claude("a",{}),claude("b",{}));
  }
  const result = await parseChunks(chunks());
  assert.equal(result.malformed,0);
  assert.equal(result.calls.length,2);
  assert.equal(result.loops.length,1);
});

test("documentation links, image paths and local heading fragments resolve", () => {
  const {readFileSync, readdirSync, statSync} = require("node:fs");
  const {dirname, resolve} = require("node:path");
  const documents = [".", "launch", "site"].flatMap(directory =>
    readdirSync(directory).filter(file => /\.(md|html)$/.test(file) && file !== "looplens.html")
      .map(file => resolve(directory, file)));
  for (const file of documents) {
    const content = readFileSync(file, "utf8");
    const links = content.matchAll(/(?:\]\(|(?:href|src)=")([^")\s]+)/g);
    for (const [,link] of links) {
      if (/^(?:https?:|mailto:)/.test(link)) continue;
      const [path, fragment] = link.split("#");
      const target = path ? resolve(dirname(file), decodeURIComponent(path)) : file;
      const context = file + " links to " + link;
      // The portable app is generated after the Node tests.
      if (target === resolve("looplens.html")) {
        assert.ok(!fragment || fragment === "fr", context);
        continue;
      }
      assert.ok(statSync(target, {throwIfNoEntry:false})?.isFile(), context);
      if (!fragment) continue;
      const source = readFileSync(target, "utf8");
      const headings = Array.from(source.matchAll(/^#+ (.+)$/gm), match =>
        match[1].toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, "").replaceAll(" ", "-"));
      assert.ok(source.includes('id="' + fragment + '"') || headings.includes(fragment), context);
    }
  }
});

test("OpenAI Responses request prompts split loops while tool outputs keep them intact", () => {
  const done = call_id => ({
    type:"response.output_item.done",
    item:{type:"function_call",name:"read_file",arguments:'{"path":"demo.txt"}',call_id}
  });
  const request = input => ({type:"response.create",input});
  const result = parseSession(lines(
    request("Read the example"),done("a"),
    request([{type:"function_call_output",call_id:"a",output:"Example"}]),done("b"),
    request([{role:"user",content:"Try again"}]),done("c"),
    request("Try again"),done("d")
  ));
  assert.equal(result.calls.length,4);
  assert.deepEqual(result.loops,[{start:0,width:1,count:2,length:2}]);
});

test("OpenAI Responses arrays keep completed calls, scopes and conversation boundaries", () => {
  const response = (id,...output) => ({object:"response",conversation:{id},output});
  const tool = (call_id,namespace = "files") => ({
    type:"function_call",call_id,namespace,name:"read",arguments:'{"path":"demo.ts"}',status:"completed"
  });
  const custom = {type:"custom_tool_call",call_id:"c",name:"patch",input:"example"};
  const result = parseSession(lines(
    response("one", {type:"message"},tool("1"),tool("1"),{...tool("2"),status:"incomplete"}),
    response("one", tool("2"),tool("3","other")),
    response("two", tool("3","other"),custom,{...custom,call_id:"d"}),
    {role:"user",content:"continue"},response("two",{...custom,call_id:"e"})
  ));
  assert.equal(result.calls.length,7);
  assert.equal(result.calls[0].source,"OpenAI Responses");
  assert.equal(result.calls[0].name,"files.read");
  assert.equal(result.calls[0].label,"demo.ts");
  assert.deepEqual(result.loops.map(loop => loop.start),[0,4]);
});

test("Responses and Realtime snapshots require an output array even when empty", () => {
  const done = call_id => ({type:"response.output_item.done",item:{type:"function_call",name:"read",arguments:"{}",call_id}});
  const parse = middle => parseSession(lines(done("a"),middle,done("b")));
  for (const wrap of [
    output => ({object:"response",output}),
    output => ({object:"realtime.response",output}),
    output => ({type:"response.completed",response:{output}}),
    output => ({type:"response.done",response:{output}})
  ]) {
    for (const invalid of [undefined,null,false,0,{},"private-marker"]) {
      const result = parse(wrap(invalid));
      assert.equal(result.malformedReasons.get(2),"Invalid response snapshot: expected an output array");
      assert.deepEqual(result.loops,[]);
    }
    assert.equal(parse(wrap([])).loops.length,1);
    assert.equal(parse(wrap([done("c").item])).calls.length,3);
  }
  assert.equal(parse({type:"response.created",response:{object:"response"}}).malformed,0);
});

test("untyped Responses items break streams and roll back earlier calls in a snapshot", () => {
  const done = item => ({type:"response.output_item.done",item});
  const call = call_id => ({type:"function_call",name:"read",arguments:"{}",call_id});
  const snapshot = (...output) => ({object:"response",output});
  for (const invalid of [undefined,null,false,[],{}, {type:0},{type:"  "}]) {
    const stream = parseSession(lines(done(call("a")),done(invalid),done(call("b"))));
    assert.match(stream.malformedReasons.get(2),/Invalid response output item/);
    assert.deepEqual(stream.loops,[]);
    const result = parseSession(lines(snapshot(call("a"),invalid),snapshot(call("a"),call("b"))));
    assert.deepEqual(result.calls.map(c => c.lineNumber),[2,2]);
    assert.equal(result.diagnostics.duplicateCalls,0);
    assert.equal(result.loops.length,1);
  }
  const valid = parseSession(lines(done(call("a")),done({type:"reasoning"}),done(call("b"))));
  assert.equal(valid.malformed,0);
  assert.equal(valid.loops.length,1);
});

test("invalid tool statuses cannot consume a corrected Responses or Codex call ID", () => {
  const done = item => ({type:"response.output_item.done",item});
  const call = (call_id,status) => ({type:"function_call",name:"read",arguments:"{}",call_id,status});
  for (const wrap of [done,codex]) {
    for (const status of [false,true,0,null,"","  ",[],{}]) {
      const result = parseSession(lines(wrap(call("a")),wrap(call("b",status)),wrap(call("b","completed"))));
      assert.deepEqual(result.calls.map(c => c.lineNumber),[1,3]);
      assert.deepEqual(result.loops,[]);
      assert.match(result.malformedReasons.get(2),/Invalid tool status/);
    }
    const result = parseSession(lines(wrap(call("a","in_progress")),wrap(call("a","incomplete")),
      wrap({type:"message",status:false}),wrap(call("a","completed"))));
    assert.equal(result.malformed,0);
    assert.deepEqual(result.calls.map(c => c.lineNumber),[4]);
  }
});

test("Responses streams ignore argument deltas and deduplicate final output", () => {
  const tool = call_id => ({type:"function_call",call_id,name:"read",arguments:'{"path":"a"}'});
  const response = (id,output) => ({object:"response",conversation:{id},output});
  const done = item => ({type:"response.output_item.done",item});
  const result = parseSession(lines(
    {type:"response.created",response:response("one",[])},
    {type:"response.output_item.added",item:tool("pending")},
    {type:"response.function_call_arguments.delta",delta:"a"},
    done(tool("a")),done({type:"message"}),
    {type:"response.completed",response:response("one",[tool("a"),tool("b")])},
    {type:"response.created",response:response("two",[])},
    done(tool("a"))
  ));
  assert.equal(result.calls.length,3);
  assert.deepEqual(result.loops,[{start:0,width:1,count:2,length:2}]);
});

test("CLI stops parsing flags after the option terminator", () => {
  const {spawnSync} = require("node:child_process");
  const fs = require("node:fs");
  const cli = require("node:path").resolve("cli.js");
  const cwd = fs.mkdtempSync("fixture-");
  const run = (...args) => spawnSync(process.execPath,[cli,...args],{cwd,encoding:"utf8"});
  try {
    fs.writeFileSync(cwd + "/--help",lines(claude("a",{})));
    fs.writeFileSync(cwd + "/--near",lines(claude("b",{timeout:1}),claude("c",{timeout:2})));
    assert.equal(run("--unknown").status,1);
    const budget = "--max-repeat-tokens=0";
    fs.writeFileSync(cwd + "/" + budget,lines(claude("a",{})) + "\n{");
    const duplicate = run("--strict",budget,budget,"--",budget);
    assert.equal(duplicate.status,1);
    assert.equal(duplicate.stdout,"");
    const strict = run("--strict","--json",budget,"--","--help",budget);
    assert.equal(strict.status,3);
    assert.equal(strict.stderr,"baseline: --strict rejected malformed input at line 2: Invalid JSON line\n");
    assert.equal(JSON.parse(strict.stdout).baseline.malformed,1);
    const result = JSON.parse(run("--json","--","--near","--help").stdout);
    assert.equal(result.session.repeats,0);
    assert.equal(result.baseline.calls,1);
    assert.equal(JSON.parse(run("--near","--json","--","--near").stdout).session.repeats,1);
  } finally {
    fs.rmSync(cwd,{recursive:true});
  }
});

test("configured website builds use canonical project URLs for each locale", t => {
  const fs = require("node:fs");
  const {resolve} = require("node:path");
  const {execFileSync, spawnSync} = require("node:child_process");
  const cwd = fs.mkdtempSync("fixture-site-");
  t.after(() => fs.rmSync(cwd,{recursive:true}));
  for (const file of ["index.html","analyze.js","app.js","locale.js","site","docs","examples"]) {
    fs.cpSync(file,resolve(cwd,file),{recursive:true});
  }
  for (const [address,base] of [
    ["https://example.org/apps/looplens","https://example.org/apps/looplens"],
    ["https://example.org/工具/عرض التجربة/",
      "https://example.org/%E5%B7%A5%E5%85%B7/%D8%B9%D8%B1%D8%B6%20%D8%A7%D9%84%D8%AA%D8%AC%D8%B1%D8%A8%D8%A9"],
    ["https://example.org/d%C3%A9mo%20%23%201/price$&sale/",
      "https://example.org/d%C3%A9mo%20%23%201/price$&amp;sale"]
  ]) {
    execFileSync(process.execPath,[resolve("build-site.mjs")],{
      cwd,env:{...process.env, LOOPLENS_SITE_URL:address}
    });
    for (const page of ["index.html","fr.html","guide.html","guide-fr.html"]) {
      const html = fs.readFileSync(resolve(cwd,"site-dist",page),"utf8");
      const url = base + "/" + (page === "index.html" ? "" : page);
      const guide = page.startsWith("guide");
      assert.ok(html.includes(`rel="canonical" href="${url}"`),page);
      const en = base + "/" + (guide ? "guide.html" : "");
      const fr = base + "/" + (guide ? "guide-fr.html" : "fr.html");
      for (const [lang,href] of [["en",en],["fr",fr],["x-default",en]]) {
        assert.ok(html.includes(`hreflang="${lang}" href="${href}"`),page + " " + lang);
      }
      const card = page.endsWith("fr.html") ? "social-fr.png" : "social.png";
      assert.ok(html.includes(`property="og:url" content="${url}"`));
      assert.ok(html.includes(`property="og:image" content="${base}/images/${card}"`));
      const png = fs.readFileSync(resolve(cwd,"site-dist/images",card));
      // PNG stores width and height in the first eight bytes of IHDR data.
      const width = png.readUInt32BE(16);
      const height = png.readUInt32BE(20);
      assert.ok(html.includes(`property="og:image:width" content="${width}"`),page);
      assert.ok(html.includes(`property="og:image:height" content="${height}"`),page);
    }
  }

  const index = resolve(cwd,"site-dist/index.html");
  const published = fs.readFileSync(index);
  fs.unlinkSync(resolve(cwd,"docs/mobile.png"));
  const broken = spawnSync(process.execPath,[resolve("build-site.mjs")],{cwd});
  assert.equal(broken.status,1);
  assert.deepEqual(fs.readFileSync(index),published);
  assert.equal(fs.readdirSync(cwd).some(file => file.startsWith(".site-dist-")),false);
});

test("argument depth limit counts object and array edges consistently", () => {
  function nested(depth) {
    let value = "leaf";
    for (let i = 0; i < depth; i++) value = i % 2 ? {child:value} : [value];
    return value;
  }
  const result = parseSession(lines(
    claude("1",nested(128)),claude("2",nested(129)),claude("2",nested(128))
  ));
  assert.equal(result.firstMalformedLine,2);
  assert.equal(result.calls.length,2);
  assert.equal(result.loops.length,0);
});

test("missing tool inputs remain distinct from explicit null in both modes", () => {
  const {calls,loops} = parseSession(lines(
    claude("missing"),claude("null",null),claude("another",null)
  ));
  assert.deepEqual(loops,[{start:1,width:1,count:2,length:2}]);
  assert.deepEqual(findLoops(calls,true),loops);
});

test("estimated comparison changes use current minus baseline to the millisecond", () => {
  const {compareReports} = require("./analyze");
  const current = {calls:2,repeats:1,tokens:8,seconds:0.2};
  const baseline = {...current,tokens:11,seconds:0.301};
  const comparison = compareReports(current,baseline);
  assert.equal(comparison.tokenDelta,-3);
  assert.equal(comparison.secondsDelta,-0.101);
  assert.equal(compareReports(current,{...baseline,seconds:null}).secondsDelta,null);
});

test("CLI help examples run on the bundled logs and report the expected sessions", () => {
  const {execFileSync} = require("node:child_process");
  const {readFileSync} = require("node:fs");
  const help = execFileSync(process.execPath,["cli.js","--help"],{encoding:"utf8"});
  for (const line of help.split("\n")) assert.ok(line.length <= 80,line);
  const commands = help.split("Examples\n")[1].trim().split("\n");
  const outputs = commands.map(command => {
    const [invocation,stdin] = command.trim().split(" < ");
    const [node,script,...args] = invocation.split(" ");
    assert.deepEqual([node,script],["node","cli.js"]);
    const input = stdin ? readFileSync(stdin) : undefined;
    return execFileSync(process.execPath,[script,...args],{encoding:"utf8",input});
  });
  assert.match(outputs[0],/Repeat rate: 40%/);
  const comparison = JSON.parse(outputs[1]);
  assert.equal(comparison.session.calls,4);
  assert.equal(comparison.baseline.calls,3);
  assert.equal(comparison.repeatDelta,0);
  assert.equal(JSON.parse(outputs[2]).session.firstUntimedRepeatLine,2);
  assert.match(outputs[3],/Repeat rate: 40%/);
});

test("Chat custom tools keep raw text distinct from function arguments", () => {
  const custom = id => ({type:"custom",id,custom:{name:"run",input:"echo demo"}});
  const fn = {type:"function",id:"a",function:{name:"run",arguments:JSON.stringify("echo demo")}};
  const message = (...tool_calls) => ({role:"assistant",tool_calls});
  const result = parseSession(lines(message(fn,custom("b")),{
    object:"chat.completion",choices:[{finish_reason:"tool_calls",message:message(custom("c"))}]
  }));
  assert.equal(result.calls.length,3);
  assert.deepEqual(result.loops,[{start:1,width:1,count:2,length:2}]);
  assert.deepEqual(findLoops(result.calls,true),result.loops);
});

test("malformed Chat tool lists break repeats without consuming corrected IDs", () => {
  const read = id => ({type:"function",id,function:{name:"read",arguments:"{}"}});
  const message = tool_calls => ({role:"assistant",tool_calls});
  const completion = message => ({object:"chat.completion",choices:[{finish_reason:"tool_calls",message}]});
  for (const list of [{}, "invalid", [null], [{}], [read("b"),{type:42}], [read("b"),{type:" "}]]) {
    for (const row of [message(list),completion(message(list))]) {
      const result = parseSession(lines(message([read("a")]),row,message([read("b")])));
      assert.deepEqual(result.diagnostics.malformedLines,[2]);
      assert.deepEqual(result.calls.map(call => call.lineNumber),[1,3]);
      assert.equal(result.diagnostics.duplicateCalls,0);
      assert.deepEqual(result.loops,[]);
      assert.deepEqual(findLoops(result.calls,true),[]);
    }
  }
  const legacy = {function_call:read("a").function};
  const result = parseSession(lines(
    {...message(null),...legacy}, {...message([]),...legacy}, message([{type:"future_tool"}])
  ));
  assert.equal(result.malformed,0);
  assert.equal(result.calls.length,2);
});

test("malformed Chat tool names break repeats and release IDs from the entire line", () => {
  const read = id => ({type:"function",id,function:{name:"read",arguments:"{}"}});
  const message = (...tool_calls) => ({role:"assistant",tool_calls});
  for (const invalid of [
    message({type:"function",function:{arguments:"{}"}}),
    message(read("b"),{type:"custom",custom:{name:"  ",input:"text"}}),
    {role:"assistant",function_call:{name:42,arguments:"{}"}}
  ]) {
    const completion = {object:"chat.completion",choices:[{
      finish_reason:invalid.function_call ? "function_call" : "tool_calls",message:invalid
    }]};
    for (const row of [invalid,completion]) {
      const result = parseSession(lines(message(read("a")),row,message(read("b"))));
      assert.deepEqual(result.diagnostics.malformedLines,[2]);
      assert.equal(result.diagnostics.duplicateCalls,0);
      assert.deepEqual(result.calls.map(call => call.lineNumber),[1,3]);
      assert.deepEqual(result.loops,[]);
      assert.deepEqual(findLoops(result.calls,true),[]);
    }
  }
});

test("invalid replay IDs interrupt repeats while absent IDs stay anonymous", () => {
  const fn = {name:"read",arguments:"{}"};
  for (const row of [
    id => claude(id,{}),
    id => ({role:"assistant",content:[{type:"server_tool_use",id,name:"search",input:{}}]}),
    id => ({role:"assistant",tool_calls:[{type:"function",id,function:fn}]}),
    id => codex({type:"function_call",call_id:id,...fn}),
    id => ({object:"response",output:[{type:"shell_call",id,action:{commands:["pwd"]}}]}),
    id => ({type:"response.output_item.done",item:{type:"local_shell_call",call_id:id,
      action:{type:"exec",command:["pwd"]}}})
  ]) {
    for (const id of [""," ",0,{},[]]) {
      const result = parseSession(lines(row("a"),row(id),row(id),row(null),row(undefined)));
      assert.deepEqual(result.diagnostics.malformedLines,[2,3]);
      assert.equal(result.diagnostics.duplicateCalls,0);
      assert.deepEqual(result.calls.map(call => call.lineNumber),[1,4,5]);
      assert.deepEqual(result.loops,[{start:1,width:1,count:2,length:2}]);
      assert.deepEqual(findLoops(result.calls,true),result.loops);
    }
  }
});

test("alternative Chat choices may reuse call IDs while replayed completions stay deduplicated", () => {
  const tool_calls = ["a","b"].map(id => ({id,type:"function",function:{name:"read",arguments:"{}"}}));
  const choices = [0,1].map(index => ({index,finish_reason:"tool_calls",message:{role:"assistant",tool_calls}}));
  const response = {object:"chat.completion",id:"synthetic",choices};
  const result = parseSession(lines(response,{...response,choices:[...choices].reverse()}));
  assert.equal(result.calls.length,4);
  assert.deepEqual(result.loops.map(loop => loop.start),[0,2]);
});

test("Chat choice positions cannot collide with explicit indexes when tool IDs repeat", () => {
  const choice = (index,name) => ({
    index,finish_reason:"tool_calls",message:{role:"assistant",tool_calls:[
      {id:"shared",type:"function",function:{name,arguments:"{}"}}
    ]}
  });
  for (const choices of [
    [choice(1,"read"),choice(undefined,"write")],
    [choice(null,"read"),choice(0,"write")]
  ]) {
    const response = {object:"chat.completion",id:"example",choices};
    const result = parseSession(lines(response,response));
    assert.deepEqual(result.calls.map(call => call.name),["read","write"]);
    assert.equal(result.diagnostics.duplicateCalls,2);
    assert.equal(result.diagnostics.firstDuplicateLine,2);
    assert.equal(result.diagnostics.firstDuplicateOriginalCall,1);
  }
});

test("alternative Chat response IDs cannot collide with anonymous line numbers", () => {
  const choices = [0,1].map(index => ({
    index,finish_reason:"tool_calls",message:{role:"assistant",tool_calls:[
      {id:"shared",type:"function",function:{name:"read",arguments:"{}"}}
    ]}
  }));
  const response = id => ({object:"chat.completion",id,choices});
  for (const id of [1,"","  ",false,{},[]]) {
    const result = parseSession(lines(response(),response(id),response(null),response("1"),response("1")));
    assert.deepEqual(result.diagnostics.malformedLines,[2]);
    assert.equal(result.calls.length,6);
    assert.equal(result.diagnostics.duplicateCalls,2);
    assert.equal(result.diagnostics.firstDuplicateLine,5);
    assert.equal(result.diagnostics.firstDuplicateOriginalLine,4);
  }
});

test("invalid alternative Chat indexes roll back the whole line before a corrected replay", () => {
  const choice = (index,name) => ({
    index,finish_reason:"tool_calls",message:{role:"assistant",tool_calls:[
      {id:"shared",type:"function",function:{name,arguments:"{}"}}
    ]}
  });
  const response = index => ({
    object:"chat.completion",id:"example",choices:[choice(0,"read"),choice(index,"write")]
  });
  for (const index of [0,-1,1.5,Number.MAX_SAFE_INTEGER + 1,"1",false,{},[]]) {
    const result = parseSession(lines(response(index),response(1),response(1)));
    assert.deepEqual(result.diagnostics.malformedLines,[1]);
    assert.deepEqual(result.calls.map(call => call.name),["read","write"]);
    assert.equal(result.diagnostics.duplicateCalls,2);
    assert.equal(result.diagnostics.firstDuplicateLine,3);
    assert.equal(result.diagnostics.firstDuplicateOriginalLine,2);
  }
});

test("legacy Chat function calls respect prompts, completion status and modern tool precedence", () => {
  const fn = {name:"read",arguments:'{"file":"demo"}'};
  const message = {role:"assistant",function_call:fn};
  const envelope = finish_reason => ({object:"chat.completion",choices:[{finish_reason,message}]});
  const result = parseSession(lines(
    message,{role:"function",name:"read",content:"done"},envelope("length"),envelope("function_call"),
    {role:"user",content:"next"},{...message,tool_calls:[{type:"function",function:fn,id:"a"}]}
  ));
  assert.equal(result.calls.length,3);
  assert.deepEqual(result.loops,[{start:0,width:1,count:2,length:2}]);
});

test("Responses shell batches preserve command order, environment and replay IDs", () => {
  const commands = ["git status","npm test"];
  const batch = (call_id, timeout_ms, container_id = "one") => ({
    type:"shell_call",status:"completed",call_id,action:{commands,timeout_ms},
    environment:{type:"container_reference",container_id}
  });
  const first = batch("a",100);
  const result = parseSession(lines(
    {type:"response.output_item.done",item:first},
    {type:"response.completed",response:{object:"response",output:[
      first,{...first,call_id:"partial",status:"incomplete"},batch("b",100),batch("c",200),
      batch("d",200,"two"),{...batch("e",200,"two"),action:{commands:[...commands].reverse(),timeout_ms:200}}
    ]}}
  ));
  assert.equal(result.diagnostics.duplicateCalls,1);
  assert.equal(result.calls.length,5);
  assert.equal(result.calls[0].name,"shell");
  assert.deepEqual(result.loops,[{start:0,width:1,count:2,length:2}]);
  assert.deepEqual(findLoops(result.calls,true),[{start:0,width:1,count:3,length:3}]);
});

test("shell environment types are validated before reserving replay IDs", () => {
  const batch = environment => ({type:"shell_call",call_id:"a",action:{commands:["pwd"]},environment});
  const corrected = batch({type:"local"});
  for (const wrap of [codex, item => ({object:"response",output:[item]})]) {
    for (const environment of [false,42,[],"local",{},{type:null},{type:1},{type:"  "}]) {
      const result = parseSession(lines(wrap(batch(environment)),wrap(corrected),wrap(corrected)));
      assert.equal(result.firstMalformedReason,"Missing or invalid shell environment type");
      assert.deepEqual(result.diagnostics.malformedLines,[1]);
      assert.deepEqual(result.calls.map(call => call.lineNumber),[2]);
      assert.equal(result.diagnostics.firstDuplicateLine,3);
      assert.equal(result.diagnostics.firstDuplicateOriginalLine,2);
    }
    for (const environment of [undefined,null,{type:"local"},{type:"container_auto"}]) {
      assert.equal(parseSession(lines(wrap(batch(environment)))).calls.length,1);
    }
  }
});

test("shell container references require a nonblank ID before replay detection", () => {
  const batch = (call_id,container_id) => ({
    type:"shell_call",call_id,status:"completed",action:{commands:["pwd"]},
    environment:{type:"container_reference",container_id}
  });
  const response = (...output) => ({object:"response",output});
  for (const id of [undefined,null,"","  ",0,{},[]]) {
    const parsed = parseSession(lines(
      response(batch("a","demo")),
      response(batch("b","demo"),batch("c",id)),
      response(batch("b","demo"),batch("c","demo"))
    ));
    assert.equal(parsed.firstMalformedReason,"Missing or invalid shell container_id");
    assert.deepEqual(parsed.diagnostics.malformedLines,[2]);
    assert.equal(parsed.diagnostics.duplicateCalls,0);
    assert.deepEqual(parsed.calls.map(call => call.lineNumber),[1,3,3]);
    assert.deepEqual(parsed.loops,[{start:1,width:1,count:2,length:2}]);
    assert.deepEqual(findLoops(parsed.calls,true),parsed.loops);
  }
});

test("invalid shell batches roll back sibling calls and allow corrected IDs", () => {
  const call = {type:"shell_call",status:"completed",call_id:"a",action:{commands:["npm test"]}};
  for (const commands of [undefined,[], "npm test",["npm test",null],[""],["npm test"," \t\n"]]) {
    const result = parseSession(lines(
      {object:"response",output:[call,{...call,call_id:"b",action:{commands}}]},
      {object:"response",output:[call,{...call,call_id:"b"}]}
    ));
    assert.equal(result.firstMalformedReason,"Shell batch requires a list of nonblank commands");
    assert.deepEqual(result.diagnostics.malformedLines,[1]);
    assert.deepEqual(result.calls.map(item => item.lineNumber),[2,2]);
    assert.equal(result.diagnostics.duplicateCalls,0);
    assert.deepEqual(findLoops(result.calls,true),result.loops);
    assert.equal(result.loops.length,1);
  }
});

test("Codex and Responses shell loops preserve command boundaries and working directories", () => {
  const action = {type:"exec",command:["cat","a b"],working_directory:"demo"};
  const shell = (call_id,changes = {}) => ({type:"local_shell_call",status:"completed",call_id,action,...changes});
  for (const wrap of [codex,item => ({object:"response",output:[item]})]) {
    const result = parseSession(lines(...[
      shell("a"),shell("a"),shell("b",{status:"in_progress"}),shell("b"),
      shell("c",{action:{...action,command:["cat","a","b"]}}),
      shell("d",{action:{...action,working_directory:"other"}}),
      shell("e",{action:{...action,command:[]}}),shell("f",{status:"failed"})
    ].map(wrap)));
    assert.equal(result.calls.length,4);
    assert.deepEqual(result.loops,[{start:0,width:1,count:2,length:2}]);
    assert.deepEqual(findLoops(result.calls,true),result.loops);
  }
});

test("Responses MCP calls separate servers and skip errors, partial calls and final replays", () => {
  const call = (id,server_label,changes = {}) => ({
    type:"mcp_call",id,server_label,name:"read",arguments:'{"path":"demo"}',status:"completed",...changes
  });
  const output = [
    call("a","one"),call("b","two"),call("c","two",{status:"in_progress"}),
    call("c","two",{error:"unavailable"}),call("d","two",{status:"failed"}),call("e","two")
  ];
  const result = parseSession(lines(
    {type:"response.output_item.done",item:output[0]},
    {type:"response.completed",response:{object:"response",output}}
  ));
  assert.deepEqual(result.calls.map(call => call.name),["one.read","two.read","two.read"]);
  assert.deepEqual(result.loops,[{start:1,width:1,count:2,length:2}]);
  assert.deepEqual(findLoops(result.calls,true),result.loops);
});

test("invalid completed MCP calls break Responses loops and release staged replay IDs", () => {
  const call = id => ({type:"mcp_call",id,server_label:"files",name:"read",arguments:"{}",status:"completed"});
  const snapshot = (...output) => ({object:"response",output});
  for (const invalid of [{server_label:null},{server_label:" "},{name:" "},{id:[]},
    {arguments:"null"},{arguments:"[]"},{arguments:undefined}]) {
    const result = parseSession(lines(
      {type:"response.output_item.done",item:call("a")},
      snapshot(call("a"),call("b"),{...call("c"),...invalid}),
      snapshot(call("a"),call("b"),call("c"))
    ));
    assert.deepEqual(result.diagnostics.malformedLines,[2]);
    assert.equal(result.diagnostics.firstDuplicateLine,3);
    assert.equal(result.diagnostics.duplicateCalls,1);
    assert.deepEqual(result.calls.map(item => item.lineNumber),[1,3,3]);
    assert.deepEqual(result.loops,[{start:1,width:1,count:2,length:2}]);
    assert.deepEqual(findLoops(result.calls,true),result.loops);
  }
});

test("a corrupt Responses completion rolls back its conversation and partial IDs", () => {
  const tool = (call_id,args = "{}") => ({type:"function_call",call_id,name:"read",arguments:args});
  const completed = (id,...output) => ({type:"response.completed",response:{
    object:"response",conversation:{id},output
  }});
  const result = parseSession(lines(
    completed("first",tool("a")),
    completed("second",tool("a"),tool("b","{")),
    {type:"response.output_item.done",item:tool("a")},
    completed("second",tool("a"),tool("b")),
    completed("first",tool("a"),tool("c"))
  ));
  assert.equal(result.firstMalformedLine,2);
  assert.deepEqual(result.calls.map(call => call.lineNumber),[1,4,4,5]);
  assert.deepEqual(result.loops,[{start:1,width:1,count:2,length:2}]);
});

test("multilingual JSONL imports match whole-file parsing across byte boundaries", async () => {
  const {decodeUtf8,parseChunks} = require("./analyze");
  const input = {path:"résumé/雪/𐐀.txt"};
  const log = ["\uFEFF",lines(claude("a",input)),"",lines(claude("b",input)),"{",lines(claude("c",input))].join("\r\n");
  const expected = parseSession(log);
  const bytes = Buffer.from(log);
  let seed = 4321;
  for (const limit of [1,3,7,16,37,73,128,256]) {
    const chunks = [];
    let start = 0;
    while (start < bytes.length) {
      seed = Math.imul(seed,16807) >>> 0;
      const end = start + 1 + seed % limit;
      chunks.push(bytes.subarray(start,end));
      start = end;
    }
    assert.deepEqual(await parseChunks(decodeUtf8(chunks)),expected,"chunk limit " + limit);
  }
});

test("benchmark scenarios preserve expected loop counts without timing thresholds", () => {
  const {execFileSync} = require("node:child_process");
  const output = execFileSync(process.execPath,["benchmark.js"],{encoding:"utf8"});
  const reports = output.trim().split("\n").map(line => JSON.parse(line));
  for (const report of reports) {
    assert.ok(Number.isFinite(report.elapsedMs) && report.elapsedMs >= 0);
    delete report.elapsedMs;
  }
  assert.deepEqual(reports,[
    {scenario:"repeated pairs",bytes:10500000,calls:100000,loops:1,repeats:99998,malformed:0},
    {scenario:"32 MiB result",bytes:33554721,calls:2,loops:1,repeats:1,malformed:0},
    {scenario:"near retries",bytes:12978000,calls:100000,loops:1,repeats:99999,malformed:0}
  ]);
});

test("the CLI repeat budget reports counts even when a run exceeds the threshold", () => {
  const {spawnSync} = require("node:child_process");
  const run = (...args) => spawnSync(process.execPath,[
    "cli.js","--json","examples/claude-code.jsonl",...args
  ],{encoding:"utf8"});
  const below = run("--max-repeats=2");
  assert.equal(below.status,0);
  const above = run("--max-repeats=1","examples/codex.jsonl");
  assert.equal(above.status,2);
  assert.equal(JSON.parse(above.stdout).session.repeats,2);
  assert.equal(JSON.parse(above.stdout).baseline.repeats,2);
  for (const args of [["--max-repeats="],["--max-repeats=-1"],["--max-repeats=1.5"],
    ["--max-repeats=9007199254740992"],["--max-repeats=1","--max-repeats=2"]]) {
    const invalid = run(...args);
    assert.equal(invalid.status,1);
    assert.match(invalid.stderr,/non-negative integer/);
  }
  assert.equal(run("--max-repeats=0","examples/missing.jsonl").status,1);
});

test("the comparison budget requires a baseline and ignores unchanged or improved counts", () => {
  const {spawnSync} = require("node:child_process");
  const cli = (limit, baseline, repeats = 2) => spawnSync(process.execPath,[
    "cli.js","--json","--max-repeat-increase=" + limit,"-",...(baseline ? [baseline] : [])
  ],{encoding:"utf8",input:lines(...Array.from({length:repeats + 1},() => claude(null,{})))});
  const sample = "examples/codex.jsonl";
  assert.equal(cli(0,sample,1).status,0);
  assert.equal(cli(0,sample).status,0);
  assert.equal(cli(1,sample,3).status,0);
  const regression = cli(0,sample,3);
  assert.equal(regression.status,2);
  assert.equal(JSON.parse(regression.stdout).repeatDelta,1);
  assert.match(cli(0).stderr,/requires a baseline/);
  assert.equal(cli(-1,sample).status,1);
});

test("UTF-8 BOMs keep physical line numbers across concatenated sessions", async () => {
  const {parseChunks,decodeUtf8} = require("./analyze");
  const first = { ...claude("same-id",{}), sessionId:"example-first" };
  const second = { ...claude("same-id",{}), sessionId:"example-second" };
  const input = ["\uFEFF","", "{broken", JSON.stringify(first), "\uFEFF" + JSON.stringify(second)].join("\r\n");
  const bytes = Buffer.from(input);
  const parsed = await parseChunks(decodeUtf8(Array.from(bytes, byte => Buffer.from([byte]))));
  assert.deepEqual(parsed,parseSession(input));
  assert.deepEqual(parsed.calls.map(call => call.lineNumber),[4,5]);
  assert.equal(parsed.malformed,1);
  assert.equal(parsed.firstMalformedLine,3);
  assert.deepEqual(parsed.loops,[]);
});

test("Anthropic MCP invocations respect server, client tool and prompt boundaries", () => {
  const call = (id,server_name) => ({type:"mcp_tool_use",id,server_name,name:"read",input:{path:"a"}});
  const result = {type:"mcp_tool_result",tool_use_id:"a",content:[]};
  const client = {type:"tool_use",id:"d",name:"files.read",input:{path:"a"}};
  for (const wrap of [content => ({role:"assistant",content}),
    content => ({type:"assistant",message:{role:"assistant",content}})]) {
    const parsed = parseSession(lines(
      wrap([call("a","files"),result,call("b","files")]),
      wrap([call("a","files"),client,call("c","files"),call("e","archive")]),
      {role:"user",content:"again"},wrap([call("f","archive")])
    ));
    assert.equal(parsed.calls.length,6);
    assert.equal(parsed.calls[0].name,"files.read");
    assert.equal(parsed.diagnostics.firstDuplicateOriginalCall,1);
    assert.deepEqual(parsed.loops,[{start:0,width:1,length:2,count:2}]);
    assert.deepEqual(findLoops(parsed.calls,true),parsed.loops);
  }
});

test("malformed Anthropic MCP blocks roll back earlier calls on the same line", () => {
  const call = {type:"mcp_tool_use",id:"a",server_name:"files",name:"read",input:{}};
  const message = (...content) => ({role:"assistant",content});
  for (const [invalid,reason] of [
    [{server_name:" "},"Missing or invalid MCP server name"],
    [{name:null},"Missing or invalid tool name"],
    [{input:[]},"MCP tool input must be a JSON object"],
    [{id:{}},"Invalid event or tool fields"]
  ]) {
    const parsed = parseSession(lines(message(call,{...call,id:"b",...invalid}),message(call)));
    assert.equal(parsed.firstMalformedReason,reason);
    assert.deepEqual(parsed.diagnostics.malformedLines,[1]);
    assert.equal(parsed.diagnostics.duplicateCalls,0);
    assert.deepEqual(parsed.calls.map(item => item.lineNumber),[2]);
  }
});

test("Anthropic tool stops require a tool block even when text is present", () => {
  const text = {type:"text",text:"Reading"};
  const read = id => ({type:"tool_use",id,name:"read",input:{}});
  for (const wrap of [message => message, message => ({type:"assistant",message})]) {
    const event = (content,stop_reason = "tool_use") => wrap({role:"assistant",content,stop_reason});
    const first = event([text,read("a")]);
    const last = event([read("b")]);
    for (const content of [undefined,null,[],[text]]) {
      const result = parseSession(lines(first,event(content),last));
      assert.equal(result.firstMalformedReason,"Missing tool block for stop_reason tool_use");
      assert.deepEqual(result.diagnostics.malformedLines,[2]);
      assert.deepEqual(result.calls.map(call => call.lineNumber),[1,3]);
      assert.deepEqual(result.loops,[]);
      assert.deepEqual(findLoops(result.calls,true),[]);
    }
    const replay = parseSession(lines(first,first,event([text],"end_turn"),last));
    assert.equal(replay.malformed,0);
    assert.equal(replay.diagnostics.duplicateCalls,1);
    assert.equal(replay.loops.length,1);
  }
});

test("invalid Anthropic and Claude Code tool names roll back the line and break repeats", () => {
  for (const message of [
    (...content) => ({role:"assistant",content}),
    (...content) => ({type:"assistant",message:{content}})
  ]) {
    for (const type of ["tool_use","server_tool_use"]) {
      const read = id => ({type,id,name:"read",input:{path:"demo"}});
      for (const name of [undefined,"  ",42]) {
        const invalid = {...read("c"),name};
        const result = parseSession(lines(
          message(read("a")),message(read("b"),invalid),message(read("b")),message(read("c"))
        ));
        assert.equal(result.firstMalformedReason,"Missing or invalid tool name");
        assert.deepEqual(result.diagnostics.malformedLines,[2]);
        assert.equal(result.diagnostics.duplicateCalls,0);
        assert.deepEqual(result.calls.map(call => call.lineNumber),[1,3,4]);
        assert.deepEqual(result.loops,[{start:1,width:1,count:2,length:2}]);
        assert.deepEqual(findLoops(result.calls,true),result.loops);
      }
    }
  }
});

test("Anthropic server tool calls keep search results inside the turn and remain distinct from client calls", () => {
  const block = (id,type = "server_tool_use") => ({type,id,name:"web_search",input:{query:"example gardens"}});
  const result = {type:"web_search_tool_result",tool_use_id:"srvtoolu_2",content:[
    {type:"web_search_result",url:"https://example.invalid/gardens",title:"Example gardens"}
  ]};
  const content = [block("toolu_1","tool_use"),block("srvtoolu_2"),result,block("srvtoolu_3")];
  for (const row of [{role:"assistant",content},{type:"assistant",message:{content}}]) {
    const parsed = parseSession(lines(row,row,{role:"user",content:"Try again"},
      {...row,content:[block("srvtoolu_4")],message:{content:[block("srvtoolu_4")]}}
    ));
    assert.deepEqual(parsed.calls.map(call => call.name),Array(4).fill("web_search"));
    assert.deepEqual(parsed.loops,[{start:1,width:1,count:2,length:2}]);
    assert.deepEqual(findLoops(parsed.calls,true),parsed.loops);
  }
});

test("JSON Unicode escapes and literal UTF-8 produce identical exact arguments", () => {
  const input = {file_path:"café/雪/😀.ts"};
  const literal = lines(claude("literal",input));
  const escaped = lines(claude("escaped",input))
    .replaceAll("é","\\u00e9").replaceAll("雪","\\u96ea").replaceAll("😀","\\ud83d\\ude00");
  const encoded = codex({type:"function_call",call_id:"literal",name:"Read",arguments:JSON.stringify(input)});
  const escapedArgs = JSON.stringify(input)
    .replaceAll("é","\\u00e9").replaceAll("雪","\\u96ea").replaceAll("😀","\\ud83d\\ude00");
  const {calls,loops} = parseSession([literal,escaped,lines(encoded),
    lines(codex({...encoded.payload,call_id:"escaped",arguments:escapedArgs}))].join("\n"));
  assert.deepEqual(calls.map(call => call.label),Array(4).fill(input.file_path));
  assert.deepEqual(loops,[
    {start:0,width:1,count:2,length:2}, {start:2,width:1,count:2,length:2}
  ]);
});

test("tool categories recognize action words without matching namespaces or unrelated substrings", () => {
  const {toolCategory} = require("./analyze");
  for (const [name,category] of [
    ["Bash","Run"], ["exec_command","Run"], ["run_shell_command","Run"], ["reader.local_shell","Run"],
    ["mcp__terminal__read_file","Read"], ["readShellHistory","Read"], ["list_shellfish","Other"],
    ["executive_report","Other"], ["thread","Other"], ["search_readme","Search"], ["apply_patch","Edit"]
  ]) assert.equal(toolCategory(name),category,name);
});

test("empty filenames cannot silently disable baseline regression checks", () => {
  const {spawnSync} = require("node:child_process");
  const sample = "examples/codex.jsonl";
  for (const paths of [["",sample],[sample,""],["--max-repeat-increase=0","--",sample,""]]) {
    const run = spawnSync(process.execPath,["cli.js","--json",...paths],{encoding:"utf8"});
    assert.equal(run.status,1);
    assert.match(run.stderr,/Usage:/);
    assert.equal(run.stdout,"");
  }
});

test("combined thresholds use the selected matching mode for the stdin baseline", () => {
  const {spawnSync} = require("node:child_process");
  const input = lines(claude("1",{path:"a",timeout:1}),claude("2",{path:"a",timeout:2}));
  function compare(absolute,increase,...flags) {
    const run = spawnSync(process.execPath,[
      "cli.js","--loops","--max-repeats=" + absolute,"--max-repeat-increase=" + increase,
      ...flags,"examples/codex.jsonl","-"
    ],{input,encoding:"utf8"});
    const result = JSON.parse(run.stdout);
    assert.equal(result.session.loopDetails[0].repeats,2);
    assert.equal(result.baseline.repeats,flags.includes("--near") ? 1 : 0);
    return run.status;
  }
  assert.equal(compare(2,1),2);
  assert.equal(compare(2,1,"--near"),0);
  assert.equal(compare(1,1,"--near"),2);
  assert.equal(compare(1,0),2);
});

test("strict CLI exit status distinguishes skipped input from unreadable logs and exceeded budgets", () => {
  const {spawnSync} = require("node:child_process");
  const run = (input,...args) => spawnSync(process.execPath,["cli.js","--json",...args],{input,encoding:"utf8"});
  const valid = lines(claude("one",{}),claude("two",{}));
  const partial = "{synthetic-invalid\n" + valid;
  assert.equal(run(partial,"-").status,0);
  assert.equal(run(valid,"--strict","-").status,0);
  assert.equal(run(valid,"--strict","--max-repeats=0","-").status,2);
  const current = run(partial,"--strict","--max-repeats=0","-");
  assert.equal(current.status,3);
  assert.equal(JSON.parse(current.stdout).session.firstMalformedLine,1);
  assert.equal(current.stdout.includes("synthetic-invalid"),false);
  const baseline = run(partial,"--strict","--loops","examples/codex.jsonl","-");
  assert.equal(baseline.status,3);
  assert.equal(JSON.parse(baseline.stdout).baseline.malformed,1);
  const invalid = run("{","--strict","-");
  assert.equal(invalid.status,1);
  assert.equal(invalid.stdout,"");
});

test("unnamed Gemini invocations interrupt both matching modes without consuming IDs", () => {
  const call = (tool_id,tool_name) => ({type:"tool_use",tool_id,tool_name,parameters:{}});
  for (const name of [undefined, null, "", "  ", 42]) {
    const result = parseSession(lines(
      call("one","list"),call("two",name),call("two","list"),call("three","list")
    ));
    assert.equal(result.firstMalformedLine,2);
    assert.equal(result.malformed,1);
    assert.deepEqual(result.loops,[{start:1,width:1,count:2,length:2}]);
    assert.deepEqual(findLoops(result.calls,true),result.loops);
  }
});

test("user text and images alongside tool results break Claude and Anthropic runs", () => {
  const result = {type:"tool_result",tool_use_id:"a",content:[{type:"text",text:"ok"}]};
  for (const format of ["Claude Code","Anthropic Messages"]) {
    const wrap = (role,content) => format === "Claude Code"
      ? {type:role,message:{content}} : {role,content};
    const call = id => wrap("assistant",claude(id,{path:"demo"}).message.content);
    for (const prompt of ["again",{type:"image",source:{type:"synthetic"}}]) {
      const parsed = parseSession(lines(
        call("a"),wrap("user",[result]),call("b"),
        wrap("user",[{...result,tool_use_id:"b"},prompt]),call("c")
      ));
      assert.equal(parsed.malformed,0);
      assert.deepEqual(parsed.loops,[{start:0,width:1,count:2,length:2}]);
      assert.deepEqual(findLoops(parsed.calls,true),parsed.loops);
    }
  }
});

test("local shell requires an executable but preserves empty arguments on corrected calls", () => {
  const shell = command => ({type:"local_shell_call",call_id:"a",action:{type:"exec",command}});
  const corrected = shell(["printf","%s",""]);
  for (const wrap of [codex, item => ({object:"response",output:[item]})]) {
    const result = parseSession(lines(wrap(shell(["","arg"])),wrap(corrected),wrap(corrected)));
    assert.equal(result.firstMalformedReason,"Invalid local shell exec command");
    assert.deepEqual(result.diagnostics.malformedLines,[1]);
    assert.deepEqual(result.calls.map(call => call.lineNumber),[2]);
    assert.deepEqual(JSON.parse(result.calls[0].label).command,corrected.action.command);
    assert.equal(result.diagnostics.firstDuplicateLine,3);
    assert.equal(result.diagnostics.firstDuplicateOriginalLine,2);
  }
});

test("invalid local shell commands roll back their line and allow corrected calls", () => {
  const read = call_id => ({type:"function_call",call_id,name:"read",arguments:"{}"});
  const response = (...output) => ({object:"response",output});
  for (const command of [undefined, [], ["cat",42], "pwd"]) {
    const invalid = {type:"local_shell_call",status:"completed",action:{type:"exec",command}};
    const parsed = parseSession(lines(
      response(read("a")),response(read("b"),invalid),response(read("b")),
      response({...invalid,status:"in_progress"}),response(read("c"))
    ));
    assert.equal(parsed.malformed,1);
    assert.equal(parsed.firstMalformedLine,2);
    assert.deepEqual(parsed.calls.map(call => call.lineNumber),[1,3,5]);
    assert.deepEqual(parsed.loops,[{start:1,width:1,count:2,length:2}]);
    assert.deepEqual(findLoops(parsed.calls,true),parsed.loops);
  }
});

test("custom tools require raw strings and accept empty text in all three formats", () => {
  const item = input => ({type:"custom_tool_call",name:"patch",input});
  for (const wrap of [
    input => codex(item(input)),
    input => ({object:"response",output:[item(input)]}),
    input => ({role:"assistant",tool_calls:[{type:"custom",custom:{name:"patch",input}}]})
  ]) {
    const parsed = parseSession(lines(...["",undefined,null,{},42,"",""].map(wrap)));
    assert.equal(parsed.malformed,4);
    assert.equal(parsed.firstMalformedLine,2);
    assert.deepEqual(parsed.loops,[{start:1,width:1,count:2,length:2}]);
    assert.deepEqual(findLoops(parsed.calls,true),parsed.loops);
  }
});

test("invalid namespaces cannot merge calls with unqualified tools or reserve replay IDs", () => {
  for (const wrap of [codex,item => ({object:"response",output:[item]})]) {
    for (const tool of [{type:"function_call",arguments:"{}"},{type:"custom_tool_call",input:"demo"}]) {
      const call = (call_id,namespace) => wrap({...tool,name:"read",call_id,namespace});
      for (const invalid of [false,0,[],{}]) {
        const result = parseSession(lines(call("a"),call("b",invalid),call("b",null),call("c")));
        assert.equal(result.firstMalformedLine,2);
        assert.equal(result.diagnostics.duplicateCalls,0);
        assert.deepEqual(result.calls.map(call => call.lineNumber),[1,3,4]);
        assert.deepEqual(result.loops,[{start:1,width:1,count:2,length:2}]);
        assert.deepEqual(findLoops(result.calls,true),result.loops);
      }
    }
  }
});

test("identical display names retain distinct function namespaces", () => {
  for (const wrap of [codex,item => ({object:"response",output:[item]})]) {
    const call = (name,namespace) => wrap({type:"function_call",name,namespace,arguments:"{}"});
    const result = parseSession(lines(
      call("files.read"),call("read","files"),call("read","files")
    ));
    assert.deepEqual(result.calls.map(call => call.name),Array(3).fill("files.read"));
    assert.deepEqual(result.loops,[{start:1,width:1,count:2,length:2}]);
    assert.deepEqual(findLoops(result.calls,true),result.loops);
  }
});

test("UTF-8 stream decoding handles every two-chunk split and rejects truncated CLI input", async () => {
  const {decodeUtf8,parseChunks} = require("./analyze");
  const {spawnSync} = require("node:child_process");
  const path = "demo/\u{1F4C4}.txt";
  const log = lines(claude("a",{path}),claude("b",{path})).replace("\n","\r\n");
  const expected = parseSession(log);
  const bytes = Buffer.from(log);
  for (let split = 1; split < bytes.length; split++) {
    const chunks = [bytes.subarray(0,split),bytes.subarray(split)];
    assert.deepEqual(await parseChunks(decodeUtf8(chunks)),expected,"split at " + split);
  }

  const input = Buffer.concat([bytes,Buffer.from([10,0xf0,0x9f,0x93])]);
  for (const role of ["session","baseline"]) {
    const args = role === "session" ? ["-"] : ["examples/codex.jsonl","-"];
    const cli = spawnSync(process.execPath,["cli.js","--loops","--strict",...args],{input,encoding:"utf8"});
    assert.equal(cli.status,1);
    assert.equal(cli.stdout,"");
    assert.equal(cli.stderr.trim(),role + ": Invalid UTF-8. The file ends mid-character. Export the complete log again.");
  }
});

test("CLI percent budgets compare unrounded session rates and honor strict precedence", () => {
  const {spawnSync} = require("node:child_process");
  const sample = "examples/claude-code.jsonl";
  const run = (limit,...args) => spawnSync(process.execPath,[
    "cli.js","--json","--max-repeat-percent=" + limit,...args
  ],{encoding:"utf8",input:lines(claude("a",{}),claude("b",{})) + "\n{"});
  assert.equal(run(40,sample,"examples/codex.jsonl").status,0);
  assert.equal(run(100,sample).status,0);
  assert.equal(run(0,"examples/near-match.jsonl").status,0);
  assert.equal(run(0,"--near","examples/near-match.jsonl").status,2);
  const exceeded = run(39,"--max-repeats=2",sample);
  assert.equal(exceeded.status,2);
  assert.equal(JSON.parse(exceeded.stdout).session.repeats,2);
  assert.equal(run(0,"--strict","-").status,3);
  for (const invalid of [-1,101,"", "40%", "2.5"]) {
    assert.equal(run(invalid,sample).status,1);
  }
  assert.equal(run(40,"--max-repeat-percent=40",sample).status,1);
});

test("detailed loop sources omit user-defined namespaces and MCP labels", () => {
  const {execFileSync} = require("node:child_process");
  const local = codex({type:"function_call",namespace:"private-fs",name:"private-tool",arguments:"{}"});
  const remote = {object:"response",output:[{
    type:"mcp_call",server_label:"private-server",name:"private-query",arguments:"{}"
  }]};
  const input = lines(local,remote,local,remote,{role:"user",content:"again"},remote,remote);
  const output = execFileSync(process.execPath,["cli.js","--loops","-"],{input,encoding:"utf8"});
  assert.equal(output.includes("private-"),false);
  const {loopDetails} = JSON.parse(output).session;
  assert.equal(JSON.parse(output).session.singleStepLoops,1);
  assert.equal(JSON.parse(output).session.multiStepLoops,1);
  assert.deepEqual(loopDetails.map(loop => loop.sources),[
    ["Codex","OpenAI Responses"],["OpenAI Responses"]
  ]);
});

test("near-loop counts compare each step with its original even after rolling keys expire", () => {
  const {detailedReport,summarize} = require("./analyze");
  const rows = [];
  for (const timeout of [1,...Array(14).fill(2),1]) {
    rows.push(claude(null,{path:"a",timeout}),claude(null,{path:"b",timeout:3}));
  }
  const {calls} = parseSession(lines(...rows));
  const loops = findLoops(calls,true);
  const report = detailedReport(summarize(calls,loops),calls,loops,true);
  assert.equal(report.loopDetails.length,1);
  const [loop] = report.loopDetails;
  assert.equal(loop.width,2);
  assert.equal(loop.changedRepeats,14);
  assert.equal(loop.exactRepeats,16);
  assert.equal(loop.repeats,loop.changedRepeats + loop.exactRepeats);
});

test("multi-step example spans tool results and ends on the last invocation", () => {
  const {execFileSync} = require("node:child_process");
  const report = execFileSync(process.execPath,["cli.js","--strict","--loops","examples/multi-step.jsonl"]);
  const {session} = JSON.parse(report);
  assert.equal(session.calls,4);
  assert.equal(session.multiStepLoops,1);
  assert.equal(session.repeats,2);
  const [loop] = session.loopDetails;
  assert.deepEqual([loop.width,loop.passes,loop.firstLine,loop.lastLine,loop.firstRepeatLine],[2,2,1,7,5]);
});

test("plain CLI labels widest patterns separately and excludes them from aggregate JSON", () => {
  const {execFileSync} = require("node:child_process");
  const run = (...args) => execFileSync(process.execPath,["cli.js",...args],{encoding:"utf8"});
  const multi = "examples/multi-step.jsonl";
  const retry = "examples/near-match.jsonl";
  const comparison = run(multi,retry);
  assert.match(comparison,/Widest pattern \(session\): 2 steps/);
  assert.match(comparison,/Widest pattern \(baseline\): none/);
  assert.match(run("--near",retry),/Widest pattern \(session\): 1 step$/m);
  assert.equal(JSON.parse(run("--json",multi)).session.widest,undefined);
});

test("streamed Codex patterns respect the 12-step boundary across interleaved outputs", async () => {
  const {parseChunks} = require("./analyze");
  for (const width of [12,13]) {
    const rows = [];
    for (let i = 0; i < width * 3; i++) {
      const call_id = String(i);
      rows.push(codex({type:"function_call",name:"read",call_id,arguments:JSON.stringify({path:String(i % width)})}));
      rows.push(codex({type:"function_call_output",call_id,output:"ok"}));
    }
    const result = await parseChunks(lines(...rows).match(/[\s\S]{1,17}/g));
    assert.equal(result.calls.length,width * 3);
    assert.equal(result.malformed,0);
    const expected = width === 12 ? [{start:0,width:12,length:36,count:3}] : [];
    assert.deepEqual(result.loops,expected);
    assert.deepEqual(findLoops(result.calls,true),expected);
  }
});

test("line diagnostics agree across CRLF, trailing blanks and unterminated events", async () => {
  const {parseChunks} = require("./analyze");
  const row = lines(claude("a",{}));
  for (const ending of ["","\n","\r\n","\n\n","\r\n  "]) {
    const input = "\r\n" + row + "\r\n" + row + ending;
    const extra = Number(ending.length > 0 && !["\n","\r\n"].includes(ending));
    const parsed = parseSession(input);
    assert.deepEqual(parsed.diagnostics,{lines:3+extra,blankLines:1+extra,duplicateCalls:1,firstDuplicateLine:3,firstDuplicateOriginalLine:2,firstDuplicateOriginalCall:1,timestampedCalls:0,malformedLines:[]});
    assert.deepEqual(await parseChunks([...input,""]),parsed);
  }
});

test("discarded snapshots contribute neither duplicate counts nor new call IDs", () => {
  const call = call_id => ({type:"function_call",name:"read",call_id,arguments:"{}"});
  const snapshot = (...output) => ({object:"response",output});
  const result = parseSession(lines(
    snapshot(call("a")),snapshot(call("a"),call("b"),{...call("c"),arguments:"{"}),
    snapshot(call("b"),call("c"),call("c"))
  ));
  assert.equal(result.calls.length,3);
  assert.equal(result.malformed,1);
  assert.deepEqual(result.diagnostics,{lines:3,blankLines:0,duplicateCalls:1,firstDuplicateLine:3,firstDuplicateOriginalLine:3,firstDuplicateOriginalCall:3,timestampedCalls:0,malformedLines:[2]});
});

test("detailed comparisons separate line diagnostics for session and baseline", () => {
  const {execFileSync} = require("node:child_process");
  const run = flag => JSON.parse(execFileSync(process.execPath,[
    "cli.js",flag,"examples/openai-responses.jsonl","-"
  ],{input:"\n" + lines(claude(null,{}))}));
  const details = run("--loops");
  assert.deepEqual(details.session.diagnostics,{lines:4,blankLines:0,duplicateCalls:3,firstDuplicateLine:4,firstDuplicateOriginalLine:1,firstDuplicateOriginalCall:1,timestampedCalls:0,malformedLines:[]});
  assert.deepEqual(details.baseline.diagnostics,{lines:2,blankLines:1,duplicateCalls:0,firstDuplicateLine:null,firstDuplicateOriginalLine:null,firstDuplicateOriginalCall:null,timestampedCalls:0,malformedLines:[]});
  const summary = run("--json");
  assert.equal(summary.session.diagnostics,undefined);
  assert.equal(summary.baseline.diagnostics,undefined);
});

test("timestamp coverage counts retained calls with parseable timestamps, including epoch zero", () => {
  const valid = {...claude("a",{}),timestamp:"1970-01-01T00:00:00Z"};
  const invalid = {...claude("b",{}),timestamp:"unknown"};
  const parsed = parseSession(lines(valid,valid,invalid,claude("c",{})));
  assert.equal(parsed.calls.length,3);
  assert.equal(parsed.diagnostics.timestampedCalls,1);
});

test("duration diagnostics identify only issues affecting repeat intervals", () => {
  const {summarize} = require("./analyze");
  const call = second => ({...claude(null,{}),timestamp:second == null ? undefined : "2026-01-01T00:00:0" + second + "Z"});
  for (const [times,issues] of [
    [[1,1],[]],[[1,2],[]],[[2,1],["reversed"]],[[1,null],["missing"]],
    [[2,1,null,3],["missing","reversed"]]
  ]) {
    const {calls,loops} = parseSession(lines(...times.map(call)));
    const report = summarize(calls,loops,true);
    assert.deepEqual(report.timingIssues,issues);
    assert.equal(report.timedIntervals,issues.length ? 0 : 1);
    assert.equal(report.seconds,issues.length ? null : times[1] - times[0]);
    assert.equal(summarize(calls,loops).timingIssues,undefined);
  }
});

test("line lookup keeps safe reasons for only the first twenty skipped records", () => {
  const input = "\n{private row\n".repeat(18) + lines(null,
    codex({type:"function_call",name:"read",arguments:"private arguments"}),null,claude("a",{}));
  const session = parseSession(input);
  assert.equal(session.malformed,21);
  assert.equal(session.malformedReasons.size,20);
  assert.equal(session.malformedReasons.get(2),"Invalid JSON line");
  assert.equal(session.malformedReasons.get(37),"Invalid event or tool fields");
  assert.equal(session.malformedReasons.get(38),"Invalid JSON in tool arguments");
  assert.equal(session.malformedReasons.has(39),false);
  assert.deepEqual([...session.malformedReasons.keys()],session.diagnostics.malformedLines);
});

test("strict reports retain only the first twenty malformed line numbers", () => {
  const {spawnSync} = require("node:child_process");
  const input = "\n{synthetic-private\n".repeat(10000) + lines(claude("a",{}));
  const result = spawnSync(process.execPath,["cli.js","--loops","--strict","-"],{input,encoding:"utf8"});
  assert.equal(result.status,3);
  assert.equal(result.stdout.includes("synthetic-private"),false);
  const {session} = JSON.parse(result.stdout);
  assert.equal(session.malformed,10000);
  assert.equal(session.firstMalformedLine,2);
  assert.deepEqual(session.diagnostics.malformedLines,Array.from({length:20},(_,i) => 2*i+2));
  assert.equal(session.diagnostics.lines,20001);
});

test("the malformed recovery sample reports the later loop and returns strict status", () => {
  const {spawnSync} = require("node:child_process");
  const result = spawnSync(process.execPath,["cli.js","--strict","--loops","examples/malformed-recovery.jsonl"],{encoding:"utf8"});
  assert.equal(result.status,3);
  const {session} = JSON.parse(result.stdout);
  assert.deepEqual([session.calls,session.repeats,session.loops],[3,1,1]);
  assert.deepEqual(session.diagnostics.malformedLines,[2]);
  assert.equal(session.diagnostics.blankLines,1);
  const [loop] = session.loopDetails;
  assert.deepEqual([loop.firstLine,loop.lastLine],[4,5]);
});

test("baseline rate budget compares exact fractions before rounding displayed points", () => {
  const {spawnSync} = require("node:child_process");
  const current = "examples/claude-code.jsonl";
  const baseline = "examples/codex.jsonl";
  const run = (...args) => spawnSync(process.execPath,["cli.js","--json",...args],
    {encoding:"utf8"});
  assert.equal(run("--max-rate-increase=0",current,baseline).status,0);
  assert.equal(run("--max-rate-increase=26",baseline,current).status,2);
  assert.equal(run("--max-rate-increase=27",baseline,current).status,0);
  assert.equal(run("--max-rate-increase=0",current).status,1);
  assert.equal(run("--max-rate-increase=101",current,baseline).status,1);
  assert.equal(run("--max-rate-increase=-1",current,baseline).status,1);
  assert.equal(run("--max-rate-increase=0","--max-rate-increase=0",current,baseline).status,1);
  assert.equal(run("--max-rate-increase=26","--strict","examples/malformed-recovery.jsonl",current).status,3);

  const row = name => JSON.stringify({role:"assistant",content:[{type:"tool_use",name:"Read",input:{path:name}}]});
  const make = (repeats,calls) =>
    Array.from({length:calls},(_,i) => row(i < repeats + 1 ? "same" : String(i))).join("\n");
  const fs = require("node:fs");
  const {resolve} = require("node:path");
  const directory = fs.mkdtempSync(resolve(__dirname,"rate-budget-"));
  try {
    const equality = spawnSync(process.execPath,["cli.js","--max-rate-increase=10","-",current],
      {input:make(1,2),encoding:"utf8"});
    assert.equal(equality.status,0);
    const baselineFile = resolve(directory,"baseline.jsonl");
    fs.writeFileSync(baselineFile,make(1,10001));
    const exact = spawnSync(process.execPath,["cli.js","--max-rate-increase=0","-",baselineFile],
      {input:make(1,10001),encoding:"utf8"});
    assert.equal(exact.status,0);
    const tinyIncrease = spawnSync(process.execPath,["cli.js","--max-rate-increase=0","-",baselineFile],
      {input:make(1,10000),encoding:"utf8"});
    assert.equal(tinyIncrease.status,2);
    assert.ok(tinyIncrease.stdout.includes("Repeat rate change: 0 percentage points"));
    const baselineFromStdin = spawnSync(process.execPath,
      ["cli.js","--max-rate-increase=0",baselineFile,"-"],
      {input:make(1,10001),encoding:"utf8"});
    assert.equal(baselineFromStdin.status,0);
  } finally {
    fs.rmSync(directory,{recursive:true,force:true});
  }
});

test("a reversed timestamp leaves later loop durations intact in the downloadable sample", () => {
  const {execFileSync} = require("node:child_process");
  const output = execFileSync(process.execPath,["cli.js","--strict","--loops","examples/reversed-time.jsonl"]);
  const {session} = JSON.parse(output);
  assert.equal(session.seconds,null);
  assert.equal(session.diagnostics.timestampedCalls,5);
  const [first,second] = session.loopDetails;
  assert.deepEqual([first.seconds,first.timedIntervals,first.repeats],[null,1,2]);
  assert.deepEqual(first.timingIssues,["reversed"]);
  assert.deepEqual([second.seconds,second.timedIntervals,second.repeats],[75.25,1,1]);
  assert.deepEqual(second.timingIssues,[]);
});

test("Realtime user input splits completed calls while output items and references preserve the turn", () => {
  const done = call_id => ({
    type:"response.output_item.done",
    item:{type:"function_call",call_id,name:"read",arguments:"{}",status:"completed"}
  });
  const request = (...input) => ({type:"response.create",response:{input}});
  const prompt = {type:"message",role:"user",content:[{type:"input_text",text:"Read again"}]};
  const result = parseSession(lines(
    done("1"),request({type:"function_call_output",call_id:"1",output:"ok"}),done("2"),
    request({type:"item_reference",id:"previous"}),done("3"),
    request({type:"item_reference",id:"previous"},prompt),done("4"),
    {type:"conversation.item.create",item:prompt},done("5")
  ));
  assert.equal(result.calls.length,5);
  assert.deepEqual(result.loops,[{start:0,width:1,count:3,length:3}]);
});

test("concatenated Codex rollouts isolate reused IDs and skip replays when resuming", () => {
  const meta = id => ({type:"session_meta",payload:{id,cwd:"/sample"}});
  const run = call_id => codex({type:"function_call",name:"read",call_id,arguments:"{}"});
  const result = parseSession(lines(
    meta("first"),run("a"),run("b"),
    meta("second"),run("a"),run("b"),
    meta("third"),run("a"),
    meta("first"),run("b"),run("c"),run("d")
  ));
  assert.deepEqual(result.calls.map(call => call.lineNumber),[2,3,5,6,8,11,12]);
  assert.equal(result.diagnostics.firstDuplicateLine,10);
  assert.equal(result.diagnostics.firstDuplicateOriginalLine,3);
  assert.equal(result.diagnostics.firstDuplicateOriginalCall,2);
  assert.equal(result.diagnostics.duplicateCalls,1);
  assert.deepEqual(result.loops.map(loop => [loop.start,loop.length]),[[0,2],[2,2],[5,2]]);
  assert.deepEqual(findLoops(result.calls,true),result.loops);
});

test("every supported source retains its own copy of a shared tool ID", async () => {
  const id = "shared";
  const tool = {type:"function_call",call_id:id,name:"Read",arguments:"{}"};
  const rows = [
    copilot(id,{path:"données/図.txt"}),claude(id,{}),codex(tool),
    {type:"tool_use",tool_id:id,tool_name:"Read",parameters:{}},
    {role:"assistant",content:claude(id,{}).message.content},
    {role:"assistant",tool_calls:[{type:"function",id,function:{name:"Read",arguments:"{}"}}]},
    {type:"response.output_item.done",item:tool}
  ];
  const result = parseSession(lines(...rows,...rows));
  assert.deepEqual(result.calls.map(call => call.source),[
    "GitHub Copilot","Claude Code","Codex","Gemini CLI","Anthropic Messages","OpenAI Chat","OpenAI Responses"
  ]);
  assert.equal(result.diagnostics.duplicateCalls,7);
  const {parseChunks,decodeUtf8} = require("./analyze");
  const bytes = Buffer.from(lines(...rows,...rows));
  const chunks = Array.from(bytes,byte => Buffer.from([byte]));
  assert.deepEqual(await parseChunks(decodeUtf8(chunks)),result);
  assert.deepEqual(result.loops,[]);
  assert.deepEqual(findLoops(result.calls,true),[]);
});

test("deep property names retain their JSON values in exact and near comparisons", () => {
  function nested(entries) {
    let input = Object.fromEntries(entries);
    for (let depth = 0; depth < 125; depth++) input = {child:input};
    return input;
  }
  const entries = [["__proto__",1],["constructor",2],["toString",3],["hasOwnProperty",4]];
  for (const [name] of entries) {
    const changed = entries.map(([key,value]) => [key,key === name ? 0 : value]);
    const result = parseSession(lines(
      claude("a",nested(entries)),claude("b",nested([...entries].reverse())),claude("c",nested(changed))
    ));
    assert.equal(result.malformed,0);
    assert.deepEqual(result.loops,[{start:0,width:1,count:2,length:2}],name);
    assert.deepEqual(findLoops(result.calls,true),result.loops,name);
  }
});

test("CLI reports each exceeded budget on stderr while preserving the requested report", () => {
  const {spawnSync} = require("node:child_process");
  for (const format of [[],["--json"],["--loops"]]) {
    const run = (...flags) => spawnSync(process.execPath,["cli.js",...format,...flags,
      "examples/codex.jsonl","examples/multi-step.jsonl"],{encoding:"utf8"});
    const normal = run();
    assert.equal(normal.status,0);
    assert.equal(normal.stderr,"");
    const failed = run("--max-repeat-increase=0","--max-repeats=1","--max-rate-increase=16","--max-repeat-percent=66");
    assert.equal(failed.status,2);
    assert.equal(failed.stdout,normal.stdout);
    assert.equal(failed.stderr,"Exceeded budgets: --max-repeats=1, --max-repeat-percent=66, --max-rate-increase=16\n");
  }
});

test("strict diagnostics identify each affected input and suppress budget failures", () => {
  const {spawnSync} = require("node:child_process");
  const partial = "examples/malformed-recovery.jsonl";
  const clean = "examples/codex.jsonl";
  for (const [files,roles] of [
    [[partial],["session"]],[[clean,partial],["baseline"]],[[partial,partial],["session","baseline"]]
  ]) {
    const result = spawnSync(process.execPath,["cli.js","--strict","--max-repeats=0","--json",...files],{encoding:"utf8"});
    assert.equal(result.status,3);
    assert.equal(result.stderr,roles.map(role => role + ": --strict rejected malformed input at line 2: Invalid JSON line\n").join(""));
    assert.ok(JSON.parse(result.stdout).session.calls);
  }
});

test("strict JSON reports retain their bytes while stderr distinguishes different input failures", () => {
  const {spawnSync} = require("node:child_process");
  const input = lines(codex({type:"function_call",name:"read",arguments:"private text"}),claude("a",{}));
  for (const format of ["--json","--loops"]) {
    const run = (...flags) => spawnSync(process.execPath,["cli.js",format,...flags,"-","examples/malformed-recovery.jsonl"],
      {input,encoding:"utf8"});
    const strict = run("--strict");
    assert.equal(strict.status,3);
    assert.equal(strict.stdout,run().stdout);
    assert.equal(strict.stderr,"session: --strict rejected malformed input at line 1: Invalid JSON in tool arguments\n" +
      "baseline: --strict rejected malformed input at line 2: Invalid JSON line\n");
  }
});

test("estimated repeated token budgets use the active matching mode and accept equality", () => {
  const {spawnSync} = require("node:child_process");
  const run = (limit,...options) => spawnSync(process.execPath,["cli.js","--loops",
    "--max-repeat-tokens=" + limit,...options,"examples/near-match.jsonl"],{encoding:"utf8"});
  assert.equal(run(0).status,0);
  assert.equal(run(10,"--near").status,0);
  const failed = run(9,"--near");
  assert.equal(failed.status,2);
  assert.equal(JSON.parse(failed.stdout).session.tokens,10);
  assert.equal(failed.stderr,"Exceeded budgets: --max-repeat-tokens=9\n");
  for (const value of ["","-1","0.5","9007199254740992"]) assert.equal(run(value).status,1);
  assert.equal(run(1,"--max-repeat-tokens=2").status,1);
});

test("baseline token increase budgets read either file from stdin and allow decreases", () => {
  const {spawnSync} = require("node:child_process");
  const {readFileSync} = require("node:fs");
  const current = "examples/claude-code.jsonl";
  const baseline = "examples/codex.jsonl";
  const run = (limit,files,stdin) => spawnSync(process.execPath,["cli.js","--json",
    "--max-token-increase=" + limit,...files],{input:readFileSync(stdin),encoding:"utf8"});
  for (const [files,stdin] of [[["-",baseline],current],[[current,"-"],baseline]]) {
    const result = run(0,files,stdin);
    assert.equal(result.status,2);
    assert.equal(result.stderr,"Exceeded budgets: --max-token-increase=0\n");
    assert.equal(JSON.parse(result.stdout).tokenDelta,1);
    assert.equal(run(1,files,stdin).status,0);
  }
  assert.equal(run(0,[baseline,"-"],current).status,0);
  assert.equal(run(0,["-"],current).status,1);
  assert.equal(run(-1,[current,"-"],baseline).status,1);
});

test("detailed timing counts usable intervals across loops and handles a baseline without repeats", () => {
  const {execFileSync} = require("node:child_process");
  const {readFileSync} = require("node:fs");
  const input = readFileSync("examples/reversed-time.jsonl","utf8").trimEnd() + "\n" +
    lines(claude("one",{}),claude("two",{}));
  const {session,baseline} = JSON.parse(execFileSync(process.execPath,
    ["cli.js","--loops","-","examples/near-match.jsonl"],{input}));
  assert.deepEqual(session.timingIssues,["missing","reversed"]);
  assert.deepEqual([session.timedIntervals,session.repeats,session.seconds],[2,4,null]);
  assert.equal(session.firstUntimedRepeatLine,2);
  assert.equal(baseline.firstUntimedRepeatLine,null);
  assert.deepEqual(baseline.timingIssues,[]);
  assert.deepEqual([baseline.timedIntervals,baseline.repeats,baseline.seconds],[0,0,0]);
});

test("first repeated call counts tool invocations while its line includes results", () => {
  const {execFileSync} = require("node:child_process");
  const result = execFileSync(process.execPath,["cli.js","--loops","examples/multi-step.jsonl"]);
  const [loop] = JSON.parse(result).session.loopDetails;
  assert.deepEqual([loop.firstRepeatCall,loop.firstRepeatLine],[3,5]);
  assert.deepEqual(loop.firstPassLines,[1,3]);
});

test("first-pass source lines keep shared rows and nonzero loop offsets", () => {
  const {execFileSync} = require("node:child_process");
  const pair = {role:"assistant",content:["Read","Edit"].map(name => ({type:"tool_use",name,input:{}}))};
  const input = lines(claude("start",{}),pair,pair);
  const result = execFileSync(process.execPath,["cli.js","--loops","-"],{input});
  const [loop] = JSON.parse(result).session.loopDetails;
  assert.deepEqual(loop.firstPassLines,[2,2]);
  assert.deepEqual([loop.firstRepeatCall,loop.firstRepeatLine],[4,3]);
});

test("Realtime final snapshots retain completed calls and ignore replayed output items", () => {
  const call = call_id => ({type:"function_call",call_id,status:"completed",name:"read",arguments:"{}"});
  const response = (conversation_id,...output) => ({object:"realtime.response",conversation_id,output});
  const result = parseSession(lines(
    {type:"response.created",response:response("first",call("pending"))},
    {type:"response.output_item.done",item:call("a")},
    {type:"response.done",response:response("first",call("a"),call("b"),{...call("c"),status:"incomplete"})},
    {type:"response.done",response:response("second",call("a"))},
    response("second",call("b"))
  ));
  assert.deepEqual(result.calls.map(call => call.lineNumber),[2,3,4,5]);
  assert.equal(result.diagnostics.duplicateCalls,1);
  assert.deepEqual(result.loops.map(loop => loop.start),[0,2]);
});

test("Realtime conversation echoes split the turn only once per user item ID", () => {
  const message = (type,id) => ({type:"conversation.item." + type,item:{type:"message",role:"user",id}});
  const done = call_id => ({type:"response.output_item.done",item:{type:"function_call",call_id,name:"Read",arguments:"{}"}});
  const result = parseSession(lines(
    done("before"),message("added","a"),done("a"),message("done","a"),done("b"),
    message("create","c"),done("c"),message("created","c"),done("d"),
    message("done"),done("e"),message("done"),done("f")
  ));
  assert.deepEqual(result.loops.map(loop => [loop.start,loop.length]),[[1,2],[3,2]]);
  assert.equal(result.diagnostics.duplicateCalls,0);
  assert.equal(result.calls.length,7);
});

test("unnamed completed Responses and Codex tools interrupt exact and near matching", () => {
  for (const wrap of [codex,item => ({type:"response.output_item.done",item})]) {
    const tool = call_id => ({type:"function_call",call_id,name:"read",arguments:"{}"});
    for (const name of [undefined,"",42,"   "]) {
      const invalid = {...tool("b"),name,status:"completed"};
      const result = parseSession(lines(wrap(tool("a")),wrap(invalid),wrap(tool("b")),
        wrap({...invalid,status:"in_progress"}),wrap(tool("c"))));
      assert.deepEqual(result.diagnostics.malformedLines,[2]);
      assert.deepEqual(result.loops,[{start:1,width:1,count:2,length:2}]);
      assert.deepEqual(findLoops(result.calls,true),result.loops);
    }
  }
});

test("a corrected Realtime snapshot can replay calls rolled back on a malformed line", () => {
  const call = call_id => ({type:"function_call",call_id,name:"read",arguments:"{}"});
  const snapshot = (...output) => ({type:"response.done",response:{object:"realtime.response",output}});
  const fixed = snapshot(call("a"),call("b"),call("c"));
  const result = parseSession(lines(
    snapshot(call("a")),snapshot(call("a"),call("b"),{...call("c"),arguments:"{"}),fixed,fixed
  ));
  assert.deepEqual(result.calls.map(item => item.lineNumber),[1,3,3]);
  assert.deepEqual(result.diagnostics.malformedLines,[2]);
  assert.equal(result.diagnostics.duplicateCalls,4);
  assert.deepEqual(result.loops,[{start:1,width:1,count:2,length:2}]);
});

test("mixed timing sample has two missing gaps, one reversed and one measurable", () => {
  const {execFileSync} = require("node:child_process");
  const report = execFileSync(process.execPath,["cli.js","--strict","--loops","examples/mixed-timing.jsonl"]);
  const {session} = JSON.parse(report);
  assert.equal(session.diagnostics.timestampedCalls,4);
  assert.equal(session.loops,1);
  assert.deepEqual(session.loopDetails[0].timingIssues,["missing","reversed"]);
  assert.deepEqual([session.repeats,session.timedIntervals,session.seconds],[4,1,null]);
});

const copilot = (toolCallId,args) => ({
  type:"tool.execution_start",data:{toolCallId,toolName:"view",arguments:args}
});

test("Copilot starts preserve JSON arguments and exclude completion records", () => {
  const result = parseSession(lines(
    copilot("a",{path:"demo",line:1}),
    {type:"tool.execution_complete",data:{toolCallId:"a",success:true}},
    copilot("b",{line:1,path:"demo"}),copilot("b",{}),
    copilot("c"),copilot("d",null),copilot("e","null"),copilot("f","null")
  ));
  assert.equal(result.calls.length,6);
  assert.equal(result.calls[0].source,"GitHub Copilot");
  assert.equal(result.calls[0].label,"demo");
  assert.equal(result.diagnostics.duplicateCalls,1);
  assert.deepEqual(result.loops.map(loop => loop.start),[0,4]);
});

test("Copilot session IDs scope replays and prompts and resumes split sequences", () => {
  const start = sessionId => ({type:"session.start",data:{sessionId}});
  const result = parseSession(lines(
    start("first"),copilot("a"),{type:"user.message",data:{content:"again"}},copilot("b"),
    {type:"session.resume",data:{}},copilot("c"),start("second"),copilot("a"),copilot("b"),
    start("first"),copilot("a"),copilot("d")
  ));
  assert.equal(result.calls.length,6);
  assert.equal(result.diagnostics.duplicateCalls,1);
  assert.deepEqual(result.loops,[{start:3,width:1,count:2,length:2}]);
  assert.deepEqual(findLoops(result.calls,true),result.loops);
});

test("Copilot subagents can reuse tool IDs without merging adjacent calls", () => {
  const child = (agentId,id) => ({...copilot(id,{path:"demo"}),agentId});
  const result = parseSession(lines(
    copilot("a",{path:"demo"}),child("one","a"),child("one","a"),child("one","b"),
    child("two","a"),child("two","b")
  ));
  assert.equal(result.diagnostics.duplicateCalls,1);
  assert.deepEqual(result.loops.map(loop => loop.start),[1,3]);
  assert.deepEqual(findLoops(result.calls,true),result.loops);
});

test("Copilot MCP tools use their configured server key and original tool name", () => {
  function remote(id,server,config) {
    const row = copilot(id,{path:"README.md"});
    Object.assign(row.data,{toolName:"alias_" + id,mcpToolName:"view",
      mcpServerName:server,mcpConfigServerName:config});
    return row;
  }
  const result = parseSession(lines(remote("a","Demo","files"),remote("b","files"),remote("c","Demo","other")));
  assert.deepEqual(result.calls.map(call => call.name),["files.view","files.view","other.view"]);
  assert.deepEqual(result.loops,[{start:0,width:1,count:2,length:2}]);
  assert.deepEqual(findLoops(result.calls,true),result.loops);
});

test("malformed Copilot starts interrupt runs and leave call IDs available", () => {
  for (const data of [undefined,{}, {toolCallId:"b",toolName:" "},
    {toolCallId:0,toolName:"view"},{toolName:"view"},{toolName:1,toolCallId:"b"}]) {
    const result = parseSession(lines(copilot("a"),{type:"tool.execution_start",data},copilot("b"),copilot("c")));
    assert.equal(result.diagnostics.duplicateCalls,0);
    assert.deepEqual(result.diagnostics.malformedLines,[2]);
    assert.deepEqual(result.loops,[{start:1,width:1,count:2,length:2}]);
    assert.deepEqual(findLoops(result.calls,true),result.loops);
  }
});

test("both guides' token budget commands pass exactly at the documented limits", () => {
  const {readFileSync} = require("node:fs");
  const {spawnSync} = require("node:child_process");
  for (const guide of ["site/guide.html","site/guide-fr.html"]) {
    const html = readFileSync(guide,"utf8");
    const commands = [...html.matchAll(/<code>node cli\.js ([^<]*--max-repeat-tokens=[^<]*)<\/code>/g)];
    assert.equal(commands.length,1,guide);
    const args = commands[0][1].split(" ");
    const run = flags => spawnSync(process.execPath,["cli.js",...flags],{encoding:"utf8"});
    const result = run(args);
    assert.equal(result.status,0,guide);
    const {session,baseline} = JSON.parse(result.stdout);
    assert.deepEqual([session.tokens,baseline.tokens],[19,18]);
    for (const flag of ["--max-repeat-tokens=18","--max-token-increase=0"]) {
      const lower = args.map(arg => arg.startsWith(flag.split("=")[0] + "=") ? flag : arg);
      const failure = run(lower);
      assert.equal(failure.status,2,guide);
      assert.equal(failure.stderr,"Exceeded budgets: " + flag + "\n");
    }
  }
});

test("Realtime conversation creation scopes output IDs before the first response snapshot", () => {
  const created = id => ({type:"conversation.created",conversation:{object:"realtime.conversation",id}});
  const item = call_id => ({type:"response.output_item.done",
    item:{type:"function_call",call_id,name:"read",arguments:"{}"}});
  const result = parseSession(lines(
    created("one"),item("a"),item("b"),
    created("two"),item("a"),created("two"),item("b"),
    created(" "),item("a"),created("one"),item("b")
  ));
  assert.deepEqual(result.calls.map(call => call.lineNumber),[2,3,5,7]);
  assert.deepEqual(result.loops.map(loop => [loop.start,loop.length]),[[0,2],[2,2]]);
  assert.equal(result.diagnostics.duplicateCalls,2);
  assert.equal(result.diagnostics.firstDuplicateLine,9);
  assert.equal(result.diagnostics.firstDuplicateOriginalLine,5);
});

test("a mid-response Realtime import links the first snapshot by response ID", () => {
  const call = call_id => ({type:"function_call",call_id,name:"read",arguments:"{}"});
  const item = {type:"response.output_item.done",response_id:"r",item:call("a")};
  const done = (id,conversation_id,...output) => ({type:"response.done",response:{id,conversation_id,output}});
  const result = parseSession(lines(item,done("r","first",call("a"),call("b")),
    done("r","first",call("a")),done("next","second",call("a"))));
  assert.deepEqual(result.calls.map(call => call.lineNumber),[1,2,4]);
  assert.equal(result.diagnostics.duplicateCalls,2);
  assert.deepEqual(result.loops,[{start:0,width:1,length:2,count:2}]);
  const separate = parseSession(lines(item,done("other","second",call("a"))));
  assert.equal(separate.calls.length,2);
  assert.deepEqual(separate.loops,[]);
});

test("Copilot timing prefers the original timestamp of forwarded events", () => {
  const event = (id,timestamp,occurredAt) => ({
    ...copilot(id,{}),agentId:"remote",timestamp,occurredAt
  });
  const {calls,loops,diagnostics} = parseSession(lines(
    event("a","2026-01-01T00:00:11Z","2026-01-01T00:00:01Z"),
    event("b","2026-01-01T00:00:30Z","2026-01-01T00:00:02Z"),
    event("c","2026-01-01T00:00:03Z","unavailable"),
    event("d","2026-01-01T00:00:04Z")
  ));
  assert.equal(diagnostics.timestampedCalls,4);
  const {summarize} = require("./analyze");
  assert.equal(summarize(calls,loops).seconds,3);
});

test("interleaved Copilot agents can deliver completion replays without adding calls", () => {
  const call = (agentId,id) => ({...copilot(id,{}),agentId});
  const complete = {type:"tool.execution_complete",agentId:"one",data:{toolCallId:"a",success:true}};
  const result = parseSession(lines(call("one","a"),complete,call("two","a"),
    complete,call("two","b"),call("one","a"),call("one","b")));
  assert.equal(result.calls.length,4);
  assert.equal(result.diagnostics.duplicateCalls,1);
  assert.deepEqual(result.loops,[{start:1,width:1,length:2,count:2}]);
});

test("a corrected Realtime snapshot recovers the response identity after a malformed snapshot", () => {
  const item = call_id => ({type:"function_call",call_id,name:"Read",arguments:"{}"});
  const done = (...output) => ({type:"response.done",response:{id:"r",conversation_id:"c",output}});
  const result = parseSession(lines(
    {type:"response.output_item.done",response_id:"r",item:item("a")},
    done(item("a"),item("b"),{...item("c"),name:null}),
    done(item("a"),item("b"),item("c"))
  ));
  assert.deepEqual(result.calls.map(call => call.lineNumber),[1,3,3]);
  assert.equal(result.diagnostics.duplicateCalls,1);
  assert.deepEqual(result.diagnostics.malformedLines,[2]);
  assert.deepEqual(result.loops,[{start:1,width:1,length:2,count:2}]);
});

test("Realtime late binding does not link output items to an unrelated response", () => {
  const item = {type:"function_call",call_id:"call-a",name:"Read",arguments:"{}"};
  const result = parseSession(lines(
    {type:"response.output_item.done",response_id:"before",item},
    {type:"response.done",response:{id:"other",conversation_id:"one",output:[item]}},
    {type:"response.done",response:{id:"before",conversation_id:"two",output:[item]}}
  ));
  assert.deepEqual(result.calls.map(call => call.lineNumber),[1,2,3]);
  assert.equal(result.diagnostics.duplicateCalls,0);
  assert.deepEqual(result.loops,[]);
});

test("invalid Copilot identities cannot merge tools or suppress corrected replays", () => {
  for (const fields of [{mcpServerName:{}},{mcpConfigServerName:" "},
    {mcpServerName:"files",mcpToolName:[]},{mcpServerName:"files",mcpToolName:""}]) {
    const invalid = copilot("b");
    Object.assign(invalid.data,fields);
    checkRecovery(invalid,fields.mcpToolName == null ?
      "Missing or invalid MCP server name" : "Missing or invalid tool name");
  }
  const missingId = copilot("b");
  delete missingId.data.toolCallId;
  checkRecovery(missingId,"Missing or invalid Copilot tool call ID");
  checkRecovery({...copilot("b"),agentId:42});
  checkRecovery({...copilot("b"),agentId:" "});

  function checkRecovery(invalid,reason = "Invalid event or tool fields") {
    const result = parseSession(lines(copilot("a"),invalid,copilot("b"),copilot("c")));
    assert.equal(result.firstMalformedReason,reason);
    assert.deepEqual(result.diagnostics.malformedLines,[2]);
    assert.equal(result.diagnostics.duplicateCalls,0);
    assert.deepEqual(result.calls.map(call => call.lineNumber),[1,3,4]);
    assert.deepEqual(result.loops,[{start:1,width:1,count:2,length:2}]);
    assert.deepEqual(findLoops(result.calls,true),result.loops);
  }
});

test("Responses snapshots reconcile a partial stream when the conversation first appears", () => {
  const call = call_id => ({type:"function_call",call_id,name:"read",arguments:"{}"});
  const item = {type:"response.output_item.done",response_id:"r",item:call("a")};
  const response = {object:"response",id:"r",conversation:{id:"one"},output:[call("a"),call("b")]};
  for (const snapshot of [response,{type:"response.completed",response}]) {
    const result = parseSession(lines(item,snapshot,snapshot));
    assert.deepEqual(result.calls.map(call => call.lineNumber),[1,2]);
    assert.equal(result.diagnostics.duplicateCalls,3);
    assert.equal(result.diagnostics.firstDuplicateOriginalLine,1);
    assert.deepEqual(result.loops,[{start:0,width:1,length:2,count:2}]);
  }
  const unrelated = parseSession(lines(item,{...response,id:"other",output:[call("a")]}));
  assert.equal(unrelated.calls.length,2);
  assert.deepEqual(unrelated.loops,[]);
});

test("a discarded output item cannot claim calls from a later snapshot", () => {
  const call = call_id => ({type:"function_call",call_id,name:"Read",arguments:"{}"});
  const malformed = {
    type:"response.output_item.done",response_id:"r",item:call("a"),
    role:"assistant",tool_calls:[{type:"function",function:{name:"broken",arguments:"{"}}]
  };
  const snapshot = {object:"response",id:"r",conversation:{id:"c"},output:[call("a"),call("b")]};
  const result = parseSession(lines(malformed,snapshot));
  assert.deepEqual(result.calls.map(item => item.lineNumber),[2,2]);
  assert.equal(result.diagnostics.duplicateCalls,0);
  assert.equal(result.diagnostics.firstDuplicateOriginalLine,null);
  assert.deepEqual(result.diagnostics.malformedLines,[1]);
});

test("a discarded output item keeps an earlier partial response available", () => {
  const call = call_id => ({type:"function_call",call_id,name:"Read",arguments:"{}"});
  const first = {type:"response.output_item.done",response_id:"r",item:call("a")};
  const malformed = {
    type:"response.output_item.done",response_id:"other",item:call("b"),
    role:"assistant",tool_calls:[{type:"function",function:{name:"broken",arguments:"{"}}]
  };
  const snapshot = {object:"response",id:"r",conversation:{id:"c"},output:[call("a"),call("b")]};
  const result = parseSession(lines(first,malformed,snapshot));
  assert.deepEqual(result.calls.map(item => item.lineNumber),[1,3]);
  assert.equal(result.diagnostics.duplicateCalls,1);
  assert.equal(result.diagnostics.firstDuplicateLine,3);
  assert.equal(result.diagnostics.firstDuplicateOriginalLine,1);
  assert.deepEqual(result.diagnostics.malformedLines,[2]);
});

test("plain CLI locates skipped replays per input without printing tool data", () => {
  const {execFileSync} = require("node:child_process");
  const row = claude("private-id",{file_path:"private-path"});
  const run = (...args) => execFileSync(process.execPath,["cli.js",...args],
    {input:lines(row,row),encoding:"utf8"});
  const comparison = run("--near","examples/openai-responses.jsonl","-");
  assert.ok(comparison.includes("Duplicate calls skipped (session): 3 · first at line 4 (original at line 1, call 1)"));
  assert.ok(comparison.includes("Duplicate calls skipped (baseline): 1 · first at line 2 (original at line 1, call 1)"));
  assert.doesNotMatch(comparison,/private-id|private-path/);
  assert.doesNotMatch(run("examples/openai-shell.jsonl"),/Duplicate calls skipped/);
  assert.equal(JSON.parse(run("--json","-")).session.diagnostics,undefined);
});

test("plain CLI counts untimed repeats independently for each session", () => {
  const {execFileSync} = require("node:child_process");
  const run = (...args) => execFileSync(process.execPath,["cli.js",...args],{encoding:"utf8"});
  const mixed = "examples/mixed-timing.jsonl";
  const comparison = run(mixed,"examples/reversed-time.jsonl");
  assert.ok(comparison.includes("Untimed repeats (session): 3 of 4 (missing timestamps, reversed timestamps)"));
  assert.ok(comparison.includes("Untimed repeats (baseline): 1 of 3 (reversed timestamps)"));
  const differentLines = run(mixed,"examples/openai-chat.jsonl");
  assert.match(differentLines,/Untimed repeats \(session\): .*first at line 2$/m);
  assert.match(differentLines,/Untimed repeats \(baseline\): .*first at line 3$/m);
  assert.doesNotMatch(run("examples/copilot-sdk.jsonl"),/first at line/);
  assert.ok(run("examples/copilot-sdk.jsonl").includes("Untimed repeats (session): 0 of 2"));
  assert.ok(run("examples/near-match.jsonl").includes("Untimed repeats (session): 0 of 0"));
  assert.equal(JSON.parse(run("--json",mixed)).session.timedIntervals,undefined);
});

test("untimed repeat lines identify the interval end when either endpoint is missing", () => {
  const {execFileSync} = require("node:child_process");
  const stamped = {...claude(null,{}),timestamp:"2026-01-01T00:00:01Z"};
  const missing = claude(null,{});
  const result = {type:"user",message:{content:[{type:"tool_result",content:"ok"}]}};
  for (const [rows,firstLine] of [
    [[missing,result,stamped,stamped],3],
    [[stamped,result,stamped,missing],4],
    [[stamped,result,stamped,stamped],null]
  ]) {
    const input = lines(...rows);
    const {session} = JSON.parse(execFileSync(process.execPath,["cli.js","--loops","-"],{input}));
    assert.equal(session.loopDetails[0].firstRepeatLine,3);
    for (const report of [session,session.loopDetails[0]]) {
      assert.equal(report.firstUntimedRepeatLine,firstLine);
      assert.equal(report.timedIntervals,firstLine === null ? 2 : 1);
    }
  }
});

test("impossible ISO calendar dates leave calls intact without inventing a duration", () => {
  const {summarize} = require("./analyze");
  for (const day of ["2026-02-29","2026-02-30","2024-02-30","2026-04-31","1900-02-29"]) {
    const input = lines(
      {...claude("a",{}),timestamp:day + "T00:00:00Z"},
      {...claude("b",{}),timestamp:"2026-03-02T00:00:01Z"}
    );
    const {calls,loops,malformed,diagnostics} = parseSession(input);
    assert.equal(malformed,0);
    assert.equal(diagnostics.timestampedCalls,1,day);
    const report = summarize(calls,loops,true);
    assert.equal(report.repeats,1);
    assert.equal(report.seconds,null);
    assert.deepEqual(report.timingIssues,["missing"]);
  }
});

test("Copilot falls back to a valid leap day when the forwarded date is impossible", () => {
  const timestamp = "2000-02-29T00:30:00+02:00";
  const event = {...copilot("a",{}),timestamp,occurredAt:"2000-02-30T00:00:00Z"};
  const {calls} = parseSession(lines(event));
  assert.equal(calls[0].timestamp,Date.parse("2000-02-28T22:30:00Z"));
});

test("offset timestamps yield identical detailed reports across host time zones and DST changes", () => {
  const {execFileSync} = require("node:child_process");
  const timestamps = [
    ["2026-03-08T01:59:59-05:00","2026-03-08T03:00:00-04:00"],
    ["2026-11-01T01:59:59-04:00","2026-11-01T01:00:00-05:00"],
    ["2026-11-01T01:00:00-05:00","2026-11-01T11:45:00+05:45"]
  ];
  const input = lines(...timestamps.flatMap((pair,index) =>
    pair.map(timestamp => ({...claude(null,{path:String(index)}),timestamp}))
  ));
  const run = TZ => execFileSync(process.execPath,["cli.js","--loops","-"],{
    input,encoding:"utf8",env:{...process.env,TZ}
  });
  const utc = run("UTC");
  const {session} = JSON.parse(utc);
  assert.deepEqual(session.loopDetails.map(loop => loop.seconds),[1,1,0]);
  assert.equal(session.timedIntervals,3);
  assert.equal(session.firstUntimedRepeatLine,null);
  for (const zone of ["America/New_York","Asia/Kathmandu"]) {
    assert.equal(run(zone),utc);
  }
});

test("plain CLI uses singular counts in the README Chat example and a partial capture", () => {
  const {readFileSync} = require("node:fs");
  const {execFileSync} = require("node:child_process");
  const output = execFileSync(process.execPath,["cli.js","examples/openai-chat.jsonl"],{encoding:"utf8"});
  const summary = output.split("\n").find(line => line.startsWith("session:"));
  assert.match(summary,/2 calls, 1 loop, 1 repeat, ~7 argument tokens/);
  assert.ok(readFileSync("README.md","utf8").includes(summary));
  const input = lines(claude("one",{})) + "\n{";
  const partial = execFileSync(process.execPath,["cli.js","-"],{input,encoding:"utf8"});
  assert.match(partial,/1 call, 0 loops, 0 repeats, .*1 malformed line \(first at line 2\)/);
});

test("CLI explains invalid input combinations without echoing filenames or option values", () => {
  const {spawnSync} = require("node:child_process");
  for (const [args,hint] of [
    [["--max-repeat-percent","40","private.jsonl"],"--max-repeat-percent=N"],
    [["-","-"],"standard input (-) only once"],
    [["--unknown=private"],"Put -- before filenames"],
    [["private.jsonl","a","b"],"at most one baseline"],
    [[],"non-empty path"]
  ]) {
    const result = spawnSync(process.execPath,["cli.js","--json",...args],{encoding:"utf8"});
    assert.equal(result.status,1);
    assert.equal(result.stdout,"");
    assert.ok(result.stderr.includes(hint),result.stderr);
    assert.match(result.stderr,/node cli.js --help/);
    assert.doesNotMatch(result.stderr,/private|ENOENT/);
  }
});

test("required timing checks both inputs and preserves reports and strict precedence", () => {
  const {spawnSync} = require("node:child_process");
  const run = (...args) => spawnSync(process.execPath,["cli.js",...args],{encoding:"utf8"});
  const mixed = "examples/mixed-timing.jsonl";
  const reversed = "examples/reversed-time.jsonl";
  const timed = "examples/claude-code.jsonl";
  assert.equal(run("--require-timing",timed,"examples/near-match.jsonl").status,0);
  for (const output of ["--json","--loops"]) {
    const result = run("--require-timing",output,mixed,reversed);
    assert.equal(result.status,2);
    assert.equal(result.stdout,run(output,mixed,reversed).stdout);
    assert.equal(result.stderr,"Exceeded budgets: --require-timing (session), --require-timing (baseline)\n");
  }
  const baseline = run("--require-timing",timed,reversed);
  assert.equal(baseline.status,2);
  assert.equal(baseline.stderr,"Exceeded budgets: --require-timing (baseline)\n");
  const strict = run("--require-timing","--strict",mixed,"examples/malformed-recovery.jsonl");
  assert.equal(strict.status,3);
  assert.doesNotMatch(strict.stderr,/Exceeded/);
});

test("detailed timing identifies individual calls in a multi-loop JSONL record", () => {
  const {spawnSync} = require("node:child_process");
  const content = ["a","a","b","b"].map(path => ({type:"tool_use",name:"Read",input:{path}}));
  const record = {type:"assistant",message:{content}};
  for (const timed of [false,true]) {
    const timestamp = timed ? "2026-01-01T00:00:00Z" : undefined;
    const input = "\n" + JSON.stringify({...record,timestamp});
    const result = spawnSync(process.execPath,["cli.js","--loops","--require-timing","-"],{input,encoding:"utf8"});
    assert.equal(result.status,timed ? 0 : 2);
    const {session} = JSON.parse(result.stdout);
    const locations = [session,...session.loopDetails].map(item =>
      [item.firstUntimedRepeatCall,item.firstUntimedRepeatLine]);
    assert.deepEqual(locations,timed ? [[null,null],[null,null],[null,null]] : [[2,2],[2,2],[4,2]]);
    assert.equal(session.seconds,timed ? 0 : null);
  }
});

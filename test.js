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

test("Codex detects complete cycles and preserves a partial tail", () => {
  const run = codex({ type:"function_call", name:"exec_command", arguments:'{"cmd":"test"}' });
  const patch = codex({ type:"custom_tool_call", name:"apply_patch", input:"patch" });
  const result = parseSession(lines(run, patch, run, patch, run, patch, run));
  assert.equal(result.calls[0].label, "test");
  assert.deepEqual(result.loops, [{ start:0, width:2, count:3, length:6 }]);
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

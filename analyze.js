"use strict";

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  }
  return value;
}

function parseSession(raw) {
  const calls = [];
  const seen = new Set();
  const signatures = new Map();
  let malformed = 0;
  let turn = 0;

  function add(source, id, name, args) {
    if (!name || typeof name !== "string") return;
    if (id && seen.has(id)) return;
    if (id) seen.add(id);
    const signature = JSON.stringify([turn, source, name, canonical(args)]);
    if (!signatures.has(signature)) signatures.set(signature, signatures.size);
    const target = args?.file_path ?? args?.path ?? args?.command ?? args?.cmd ?? args?.pattern;
    calls.push({
      source, name, turn, key: signatures.get(signature),
      label: typeof target === "string" ? target : JSON.stringify(args) ?? ""
    });
  }

  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let row;
    try {
      row = JSON.parse(line);
    } catch {
      malformed++;
      turn++;
      continue;
    }
    const content = row?.message?.content;
    const event = row?.payload;
    if (row?.type === "user" && (typeof content === "string" ||
        (Array.isArray(content) && content.some(item => item?.type === "text")))) turn++;
    if (row?.type === "assistant" && Array.isArray(content)) {
      for (const item of content) {
        if (item?.type === "tool_use") add("Claude Code", item.id, item.name, item.input);
      }
    }
    if (row?.type !== "response_item") continue;
    if (event?.type === "message" && event.role === "user") turn++;
    if (event?.type === "function_call") {
      let args = event.arguments;
      if (typeof args === "string") {
        try { args = JSON.parse(args); } catch { /* Keep plain text arguments. */ }
      }
      add("Codex", event.call_id, event.name, args);
    }
    if (event?.type === "custom_tool_call") add("Codex", event.call_id, event.name, event.input);
  }
  if (!calls.length) throw new Error("No supported tool calls found. Choose a Claude Code or Codex session JSONL file.");
  return { calls, malformed, loops: findLoops(calls) };
}

// Scan left to right. At each position keep the pattern covering the most calls.
function findLoops(calls) {
  const loops = [];
  let start = 0;
  while (start < calls.length) {
    let best;
    for (let width = 1; width <= 12 && start + 2 * width <= calls.length; width++) {
      let end = start + width;
      while (end < calls.length && calls[end].key === calls[end - width].key) end++;
      const count = Math.floor((end - start) / width);
      const length = count * width;
      if (count >= 2 && (!best || length > best.length)) {
        best = { start, width, count, length };
      }
    }
    if (best) loops.push(best);
    start += best?.length ?? 1;
  }
  return loops;
}

if (typeof module !== "undefined") module.exports = { parseSession, findLoops };

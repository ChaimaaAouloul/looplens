"use strict";

const maxArgumentDepth = 128;

function parseTimestamp(value) {
  if (typeof value !== "string") return NaN;
  // Date.parse can roll February 30 into March. Check the local calendar
  // date separately so a valid UTC offset can still cross midnight.
  const date = /^\s*(\d{4}-\d{2}-(?:29|30|31))/.exec(value);
  if (date && new Date(date[1] + "T00:00:00Z").getUTCDate() !== Number(date[1].slice(-2))) {
    return NaN;
  }
  return Date.parse(value);
}

function canonical(value, depth = 0) {
  if (depth > maxArgumentDepth) throw new RangeError("Tool argument depth exceeded");
  if (typeof value === "number" && !Number.isFinite(value)) {
    throw new RangeError("Tool argument exceeds the numeric range");
  }
  if (Array.isArray(value)) return value.map(item => canonical(item, depth + 1));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key], depth + 1)]));
  }
  return value;
}

const retryFields = ["timeout", "timeout_ms", "yield_time_ms", "description"];

function relaxedCommand(command) {
  // In a multiline command, trailing whitespace can change a heredoc delimiter.
  return /[\r\n]/.test(command) ? command : command.trim();
}

function retryMetadata(args) {
  if (!args || typeof args !== "object") return;
  const values = {};
  for (const field of retryFields) {
    if (Object.hasOwn(args,field)) values[field] = args[field];
  }
  for (const field of ["cmd","command"]) {
    const value = args[field];
    if (typeof value === "string" && value !== relaxedCommand(value)) {
      values[field] = value;
    }
  }
  if (Object.keys(values).length) return JSON.stringify(values);
}

function relaxedArgs(args) {
  if (!args || typeof args !== "object" || Array.isArray(args)) return args;
  const copy = {...args};
  for (const key of retryFields) delete copy[key];
  for (const key of ["cmd", "command"]) {
    if (typeof copy[key] === "string") copy[key] = relaxedCommand(copy[key]);
  }
  return copy;
}

const responseToolTypes = new Set(["function_call","custom_tool_call","local_shell_call","shell_call","mcp_call"]);

const conversationItems = new Set([
  "conversation.item.create", "conversation.item.created", "conversation.item.added", "conversation.item.done"
]);

const maxWidth = 12;

// Every comparison is at most maxWidth calls apart. Reuse a numeric key
// while a signature is in reach and release older argument strings.
function rollingKeys() {
  const recent = new Map();
  const ring = new Array(maxWidth);
  let position = 0;
  let nextKey = 0;
  return signature => {
    const slot = position++ % maxWidth;
    const key = recent.get(signature)?.key ?? nextKey++;
    const old = ring[slot];
    if (old && recent.get(old)?.slot === slot) recent.delete(old);
    ring[slot] = signature;
    recent.set(signature,{key,slot});
    return key;
  };
}

// Only use fixed, translatable labels here. The CLI and viewer display them verbatim.
class ImportDiagnostic extends TypeError {}

class NoSupportedCallsError extends Error {
  constructor(firstMalformedLine, firstMalformedReason, malformed, malformedReasons) {
    super("No supported tool calls found. Choose a supported session JSONL file.");
    this.firstMalformedLine = firstMalformedLine;
    this.firstMalformedReason = firstMalformedReason;
    this.malformed = malformed;
    this.malformedReasons = malformedReasons;
  }
}

function createParser() {
  const calls = [];
  const seen = new Map();
  const exactKey = rollingKeys();
  const relaxedKey = rollingKeys();
  let malformed = 0;
  let lineNumber = 0;
  let blankLines = 0;
  let duplicateCalls = 0;
  let firstDuplicateLine = null;
  let firstDuplicateOriginalCall = null;
  const malformedReasons = new Map();
  let turn = 0;
  let sessionId = "";
  // A truncated Realtime log may first identify its conversation in response.done.
  let pendingResponseId;
  let pendingCallIds = [];
  let timestamp;
  const lineIds = [];

  function add(source, id, name, args, scope = null) {
    if (!name || typeof name !== "string") return;
    const identity = id && JSON.stringify([sessionId, source, id]);
    if (id && seen.has(identity)) {
      firstDuplicateOriginalCall ??= seen.get(identity);
      duplicateCalls++;
      return;
    }
    const normalized = canonical(args);
    // Array serialization alone maps both missing inputs and JSON null to null.
    const prefix = [turn, source, scope, name, args !== undefined];
    const signature = JSON.stringify([...prefix, normalized]);
    const argumentText = JSON.stringify(normalized) ?? "";
    // Keep file paths and edit content exact. Relax retry metadata only.
    const approximate = JSON.stringify([...prefix, relaxedArgs(normalized)]);
    const path = args?.file_path ?? args?.path;
    const target = path ?? args?.command ?? args?.cmd ?? args?.pattern;
    if (id) {
      seen.set(identity, calls.length + 1);
      lineIds.push(identity);
    }
    const call = {
      metadata: retryMetadata(normalized),
      timestamp, lineNumber, approximate: relaxedKey(approximate),
      tokens: Math.ceil(argumentText.length / 4),
      source, name, turn, key: exactKey(signature), isPath: typeof path === "string",
      jsonLabel: typeof target !== "string",
      label: typeof target === "string" ? target : argumentText
    };
    calls.push(call);
    return call;
  }

  function decodeArguments(value) {
    return typeof value === "string" ? JSON.parse(value) : value;
  }

  function customInput(value) {
    if (typeof value !== "string") throw new TypeError("Expected custom tool text");
    return value;
  }

  function optionalCallId(id, reason = "Invalid event or tool fields") {
    if (id != null && (typeof id !== "string" || !id.trim())) {
      throw new ImportDiagnostic(reason);
    }
    return id;
  }

  function validateMcpServer(server) {
    if (typeof server !== "string" || !server.trim()) {
      throw new ImportDiagnostic("Missing or invalid MCP server name");
    }
  }

  function addMcpTool(source, item, server, input) {
    const name = completedToolName(item.name);
    validateMcpServer(server);
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      throw new ImportDiagnostic("MCP tool input must be a JSON object");
    }
    add(source, optionalCallId(item.id), server + "." + name, input, [item.type, server]);
  }

  function completedToolName(name) {
    if (typeof name !== "string" || !name.trim()) throw new ImportDiagnostic("Missing or invalid tool name");
    return name;
  }

  function addResponseTool(item, source = "OpenAI Responses") {
    if (source === "OpenAI Responses" && (typeof item?.type !== "string" || !item.type.trim())) {
      throw new ImportDiagnostic("Invalid response output item: expected an object with a nonblank type");
    }
    if (!responseToolTypes.has(item?.type)) return;
    if (item.type === "mcp_call" && source !== "OpenAI Responses") return;
    if (item.status !== undefined && item.status !== "completed") {
      if (typeof item.status !== "string" || !item.status.trim()) {
        throw new ImportDiagnostic("Invalid tool status: expected a nonblank string");
      }
      return;
    }
    if (item.type === "mcp_call") {
      if (item.error == null) addMcpTool(source, item, item.server_label, decodeArguments(item.arguments));
      return;
    }
    if (item.type === "shell_call") {
      const commands = item.action?.commands;
      if (!Array.isArray(commands) || !commands.length ||
          !commands.every(command => typeof command === "string" && command.trim())) {
        throw new ImportDiagnostic("Shell batch requires a list of nonblank commands");
      }
      // A batch has one call ID. Identical commands in different containers are distinct.
      const environment = item.environment;
      if (environment != null && (typeof environment.type !== "string" || !environment.type.trim())) {
        throw new ImportDiagnostic("Missing or invalid shell environment type");
      }
      if (environment?.type === "container_reference" &&
          (typeof environment.container_id !== "string" || !environment.container_id.trim())) {
        throw new ImportDiagnostic("Missing or invalid shell container_id");
      }
      add(source, optionalCallId(item.call_id ?? item.id), "shell", item.action,
        [item.type, canonical(environment ?? null)]);
      return;
    }
    if (item.type === "local_shell_call") {
      const action = item.action;
      if (action?.type !== "exec" || !Array.isArray(action.command) || !action.command.length ||
          !action.command.every(arg => typeof arg === "string") || action.command[0] === "") {
        throw new ImportDiagnostic("Invalid local shell exec command");
      }
      add(source, optionalCallId(item.call_id ?? item.id), "local_shell", action, item.type);
      return;
    }
    const toolName = completedToolName(item.name);
    const namespace = item.namespace ?? "";
    if (typeof namespace !== "string") throw new TypeError("Expected a tool namespace string");
    const name = namespace ? namespace + "." + toolName : toolName;
    const args = item.type === "function_call" ? decodeArguments(item.arguments) : customInput(item.input);
    add(source, optionalCallId(item.call_id ?? item.id), name, args, [item.type, namespace]);
  }

  function addChatMessage(message, branch) {
    if (message?.role !== "assistant") return;
    if (message.tool_calls != null && !Array.isArray(message.tool_calls)) {
      throw new TypeError("Expected a Chat tool call list");
    }
    if (!message.tool_calls?.length) {
      const legacy = message.function_call;
      if (legacy != null) add("OpenAI Chat", null, completedToolName(legacy.name), decodeArguments(legacy.arguments));
      return;
    }
    for (const tool of message.tool_calls) {
      if (typeof tool?.type !== "string" || !tool.type.trim()) {
        throw new TypeError("Expected a Chat tool call type");
      }
      if (tool.type !== "custom" && tool.type !== "function") continue;
      const callId = optionalCallId(tool.id);
      const id = branch && callId ? [...branch,callId] : callId;
      if (tool.type === "custom") {
        add("OpenAI Chat", id, completedToolName(tool.custom?.name), customInput(tool.custom?.input), "custom");
      } else {
        add("OpenAI Chat", id, completedToolName(tool.function?.name), decodeArguments(tool.function?.arguments));
      }
    }
  }

  function addAnthropicTools(source, message) {
    const blocks = Array.isArray(message?.content) ? message.content : [];
    let hasTool = false;
    for (const block of blocks) {
      if (block?.type === "mcp_tool_use") {
        addMcpTool(source, block, block.server_name, block.input);
      } else if (block?.type === "tool_use" || block?.type === "server_tool_use") {
        add(source, optionalCallId(block.id), completedToolName(block.name), block.input, block.type);
      } else {
        continue;
      }
      hasTool = true;
    }
    if (message?.stop_reason === "tool_use" && !hasTool) {
      throw new ImportDiagnostic("Missing tool block for stop_reason tool_use");
    }
  }

  function addCopilotTool(row) {
    const data = row.data;
    const loggedName = completedToolName(data?.toolName);
    if (typeof data.toolCallId !== "string" || !data.toolCallId.trim()) {
      throw new ImportDiagnostic("Missing or invalid Copilot tool call ID");
    }
    const occurredAt = parseTimestamp(row.occurredAt);
    if (Number.isFinite(occurredAt)) timestamp = occurredAt;
    const agent = row.agentId ?? null;
    const server = data.mcpConfigServerName ?? data.mcpServerName;
    const tool = data.mcpToolName == null ? loggedName : completedToolName(data.mcpToolName);
    if (server != null) validateMcpServer(server);
    if (agent != null && (typeof agent !== "string" || !agent.trim())) {
      throw new TypeError("Expected a non-empty Copilot agent name");
    }
    const name = server ? server + "." + tool : loggedName;
    const call = add("GitHub Copilot",[agent,data.toolCallId],name,data.arguments,[agent,server ?? null]);
    if (call && name !== data.toolName) {
      call.loggedName = data.toolName;
      call.alias = data.toolName.toLowerCase().normalize();
    }
  }

  function consume(row) {
    if (typeof row === "string") {
      throw new ImportDiagnostic("JSON string detected. Write the event object directly on the line without surrounding quotes");
    }
    if (Array.isArray(row)) {
      throw new ImportDiagnostic("JSON array detected. Write one event object per line without the outer array");
    }
    if (!row || typeof row !== "object") {
      throw new TypeError("Expected a session event");
    }
    timestamp = parseTimestamp(row.timestamp);
    const codexId = row.type === "session_meta" ? row.payload?.id : undefined;
    const copilotId = row.type === "session.start" ? row.data?.sessionId : undefined;
    const geminiId = row.type === "init" ? row.session_id : undefined;
    const response = row.type === "response.created" || row.type === "response.completed" || row.type === "response.done"
      ? row.response : row;
    const realtime = response?.object === "realtime.response" || row.type === "response.done";
    const conversationId = response?.object === "response" ? response.conversation?.id :
      realtime ? response?.conversation_id : undefined;
    const createdId = row.type === "conversation.created" ? row.conversation?.id : undefined;
    const nextId = row.sessionId ?? codexId ?? copilotId ?? geminiId ??
      (typeof createdId === "string" && createdId.trim() ? createdId : conversationId);
    if (typeof nextId === "string" && sessionId !== nextId) {
      const continuation = !sessionId && nextId === conversationId &&
        pendingResponseId && pendingResponseId === response?.id;
      sessionId = nextId;
      if (continuation) {
        for (const {id, originalCall} of pendingCallIds) {
          const identity = JSON.stringify([sessionId,"OpenAI Responses",id]);
          seen.set(identity, originalCall);
          lineIds.push(identity);
        }
      } else {
        turn++;
      }
    }
    if (row.type === "response.create") {
      const input = row.input ?? row.response?.input;
      if (typeof input === "string" ||
          (Array.isArray(input) && input.some(item => item?.role === "user"))) turn++;
    }
    if (conversationItems.has(row.type) && row.item?.role === "user") {
      const id = row.item.id;
      if (typeof id === "string" && id) {
        const key = JSON.stringify([sessionId,"Realtime user",id]);
        if (seen.has(key)) return;
        seen.set(key, lineNumber);
        lineIds.push(key);
      }
      turn++;
    }
    if (row.type === "user.message" || row.type === "session.resume") turn++;
    if (row.type === "event_msg" && row.payload?.type === "user_message") turn++;
    if (row.role === "user" && (!Array.isArray(row.content) ||
        row.content.some(block => block?.type !== "tool_result"))) turn++;
    if (row.type === "tool_use" && (row.tool_id != null || Number.isFinite(timestamp) || "tool_name" in row)) {
      if (row.tool_id == null && !Number.isFinite(timestamp)) {
        throw new ImportDiagnostic("Gemini call requires tool_id or a valid timestamp");
      }
      const parameters = row.parameters;
      if (typeof parameters === "string") {
        throw new ImportDiagnostic("The Gemini parameters field contains a string. Supply a JSON object without surrounding quotes");
      }
      if (!parameters || typeof parameters !== "object" || Array.isArray(parameters)) {
        throw new ImportDiagnostic("Gemini parameters must be a JSON object");
      }
      const id = optionalCallId(row.tool_id, "Invalid Gemini tool_id: expected a nonblank string");
      add("Gemini CLI", id, completedToolName(row.tool_name), parameters);
    }
    if (row.type === "tool.execution_start") addCopilotTool(row);
    if (row.type === "response.output_item.done") {
      const before = calls.length;
      addResponseTool(row.item);
      if (!sessionId && calls.length > before) {
        if (pendingResponseId !== row.response_id) pendingCallIds = [];
        pendingResponseId = typeof row.response_id === "string" ? row.response_id : undefined;
        const id = row.item.type === "mcp_call" ? row.item.id : row.item.call_id ?? row.item.id;
        if (pendingResponseId && id) pendingCallIds.push({id, originalCall:calls.length});
      }
    }
    if (row.type !== "response.created" &&
        (row.type === "response.completed" || response?.object === "response" || realtime)) {
      if (!Array.isArray(response?.output)) {
        throw new ImportDiagnostic("Invalid response snapshot: expected an output array");
      }
      for (const item of response.output) addResponseTool(item);
    }
    addChatMessage(row);
    if (row.object === "chat.completion" && Array.isArray(row.choices)) {
      const alternatives = row.choices.length > 1;
      let responseKey;
      const indexes = new Set();
      for (const [position,choice] of row.choices.entries()) {
        if (alternatives) turn++;
        if (choice?.finish_reason === "tool_calls" || choice?.finish_reason === "function_call") {
          if (choice.message?.role !== "assistant") {
            throw new ImportDiagnostic("Missing assistant message in Chat tool choice");
          }
          if (!choice.message.tool_calls?.length && choice.message.function_call == null) {
            throw new ImportDiagnostic("Missing tool call in Chat assistant message");
          }
          if (alternatives && choice.index != null) {
            if (!Number.isSafeInteger(choice.index) || choice.index < 0 || indexes.has(choice.index)) {
              throw new TypeError("Expected a unique nonnegative Chat choice index");
            }
            indexes.add(choice.index);
          }
          let branch = null;
          if (alternatives) {
            responseKey ??= optionalCallId(row.id) ?? lineNumber;
            // An explicit index can equal another choice's fallback array position.
            branch = [responseKey, choice.index == null ? "position" : "index", choice.index ?? position];
          }
          addChatMessage(choice.message,branch);
        }
      }
      if (alternatives) turn++;
    }
    if (row.role === "assistant") addAnthropicTools("Anthropic Messages", row);
    const content = row?.message?.content;
    const event = row?.payload;
    if (row?.type === "user" && (typeof content === "string" ||
        (Array.isArray(content) && content.some(item => typeof item === "string" || ["text","image","document"].includes(item?.type))))) turn++;
    if (row.type === "assistant") addAnthropicTools("Claude Code", row.message);
    if (row?.type !== "response_item") return;
    if (event?.type === "message" && event.role === "user") turn++;
    addResponseTool(event,"Codex");
  }
  function line(text) {
    lineNumber++;
    const trimmed = text.trim();
    if (!trimmed) {
      blankLines++;
      return;
    }
    const previousDuplicates = duplicateCalls;
    const before = calls.length;
    const previousSession = sessionId;
    const previousPendingResponseId = pendingResponseId;
    const previousPendingCallIds = pendingCallIds;
    const previousPendingCallCount = pendingCallIds.length;
    lineIds.length = 0;
    let row;
    try {
      row = JSON.parse(trimmed);
      consume(row);
      if (duplicateCalls > previousDuplicates) firstDuplicateLine ??= lineNumber;
      if (sessionId && pendingResponseId) {
        pendingResponseId = undefined;
        pendingCallIds = [];
      }
    } catch (error) {
      if (!(error instanceof SyntaxError || error instanceof RangeError || error instanceof TypeError)) throw error;
      // Native parser errors can include excerpts from the log. Keep only fixed labels.
      if (malformedReasons.size < 20) {
        let reason = "Invalid event or tool fields";
        if (trimmed === "[" || trimmed === "]") reason = "Array bracket on its own line. Export one event object per line as JSONL";
        else if (row === undefined && /^(?:event|data):/.test(trimmed)) {
          reason = "Event stream field detected. Export each complete JSON data object on its own line without SSE framing";
        } else if (row === undefined) reason = "Invalid JSON line";
        else if (error instanceof ImportDiagnostic) reason = error.message;
        else if (error instanceof SyntaxError) reason = "Invalid JSON in tool arguments";
        else if (error instanceof RangeError) reason = "Value exceeds supported limits";
        malformedReasons.set(lineNumber, reason);
      }
      calls.length = before;
      duplicateCalls = previousDuplicates;
      if (!previousDuplicates) firstDuplicateOriginalCall = null;
      sessionId = previousSession;
      pendingResponseId = previousPendingResponseId;
      pendingCallIds = previousPendingCallIds;
      pendingCallIds.length = previousPendingCallCount;
      for (const id of lineIds) seen.delete(id);
      malformed++;
      turn++;
    }
  }

  function finish() {
    const malformedLines = [...malformedReasons.keys()];
    const firstMalformedLine = malformedLines[0] ?? null;
    const firstMalformedReason = malformedReasons.get(firstMalformedLine) ?? null;
    if (!calls.length) throw new NoSupportedCallsError(firstMalformedLine, firstMalformedReason, malformed, malformedReasons);
    const timestampedCalls = calls.reduce((count,call) => count + Number.isFinite(call.timestamp),0);
    const firstDuplicateOriginalLine = firstDuplicateOriginalCall === null
      ? null : calls[firstDuplicateOriginalCall - 1].lineNumber;
    const diagnostics = {lines:lineNumber, blankLines, duplicateCalls, firstDuplicateLine,
      firstDuplicateOriginalLine, firstDuplicateOriginalCall, timestampedCalls, malformedLines};
    return { calls, malformed, firstMalformedLine, firstMalformedReason, malformedReasons, diagnostics, loops: findLoops(calls) };
  }
  return {line, finish};
}

function parseSession(raw) {
  const parser = createParser();
  const rows = raw.split("\n");
  if (rows.at(-1) === "") rows.pop();
  for (const row of rows) parser.line(row);
  return parser.finish();
}

// Replacement characters could turn different invalid paths into the same signature.
async function* decodeUtf8(chunks) {
  const decoder = new TextDecoder("utf-8", {fatal:true});
  function decode(bytes, stream) {
    try {
      return decoder.decode(bytes, {stream});
    } catch (error) {
      if (!(error instanceof TypeError)) throw error;
      if (!stream) throw new Error("Invalid UTF-8. The file ends mid-character. Export the complete log again.");
      throw new Error("Invalid UTF-8. Choose a UTF-8 JSONL file.");
    }
  }
  // UTF-32LE and UTF-16LE share their first two bytes. Inspect up to four
  // bytes across chunk boundaries to recognize BOMs and archive headers.
  function decodePrefix(prefix) {
    const [a,b,c,d] = prefix;
    if (a === 0x50 && b === 0x4b) {
      if (c === 5 && d === 6) {
        throw new Error("This ZIP archive appears empty. Choose the original JSONL file or export the session again.");
      }
      if (c === 3 && d === 4) {
        throw new Error("ZIP archive detected. Extract the archive locally and select one JSONL file.");
      }
    }
    if (a === 0x1f && b === 0x8b && c === 8) {
      throw new Error("Gzip header detected. Decompress the file locally and choose the extracted JSONL file.");
    }
    if ((a === 0xff && b === 0xfe && c === 0 && d === 0) ||
        (a === 0 && b === 0 && c === 0xfe && d === 0xff)) {
      throw new Error("Invalid UTF-8. UTF-32 byte order mark detected. Save a copy as UTF-8.");
    }
    if ((a === 0xff && b === 0xfe) || (a === 0xfe && b === 0xff)) {
      throw new Error("Invalid UTF-8. UTF-16 byte order mark detected. Save a copy as UTF-8.");
    }
    return decode(Uint8Array.from(prefix), true);
  }
  let prefix = [];
  for await (let bytes of chunks) {
    if (!bytes.length) continue;
    if (prefix && (prefix.length || [0,0x1f,0x50,0xfe,0xff].includes(bytes[0]))) {
      const take = Math.min(4 - prefix.length,bytes.length);
      prefix.push(...bytes.subarray(0,take));
      if (prefix.length < 4) continue;
      yield decodePrefix(prefix);
      bytes = bytes.subarray(take);
    }
    prefix = null;
    if (bytes.length) yield decode(bytes, true);
  }
  if (prefix?.length) yield decodePrefix(prefix);
  const final = decode(undefined, false);
  if (final) yield final;
}

async function parseChunks(chunks, isCurrent = () => true) {
  const parser = createParser();
  const fragments = [];
  for await (const chunk of chunks) {
    if (!isCurrent()) return null;
    let start = 0;
    let end;
    while ((end = chunk.indexOf("\n",start)) !== -1) {
      const part = chunk.slice(start,end);
      if (fragments.length) {
        fragments.push(part);
        parser.line(fragments.join(""));
        fragments.length = 0;
      } else {
        parser.line(part);
      }
      start = end + 1;
    }
    // Scan each chunk only once, even if a tool result spans thousands of chunks.
    if (start < chunk.length) fragments.push(chunk.slice(start));
  }
  if (!isCurrent()) return null;
  if (fragments.length) parser.line(fragments.join(""));
  return parser.finish();
}

// Scan left to right. At each position keep the pattern covering the most calls.
function findLoops(calls, near = false) {
  const field = near ? "approximate" : "key";
  const loops = [];
  let start = 0;
  while (start < calls.length) {
    let best;
    for (let width = 1; width <= maxWidth && start + 2 * width <= calls.length; width++) {
      let end = start + width;
      while (end < calls.length && calls[end][field] === calls[end - width][field]) end++;
      const count = Math.floor((end - start) / width);
      const length = count * width;
      if (count >= 2 && (!best || length > best.length)) {
        best = { start, width, count, length };
        // Widths increase, so a full suffix already wins every possible tie.
        if (start + length === calls.length) break;
      }
    }
    if (best) loops.push(best);
    start += best?.length ?? 1;
  }
  return loops;
}

function summarize(calls, loops, explainTime = false) {
  let repeats = 0;
  let tokens = 0;
  let milliseconds = 0;
  let timedIntervals = 0;
  let firstUntimedRepeatCall = null;
  let missing = false;
  let reversed = false;
  for (const {start,width,length} of loops) {
    const firstRepeat = start + width;
    for (let i = firstRepeat; i < start + length; i++) {
      repeats++;
      tokens += calls[i].tokens;
      const delta = calls[i].timestamp - calls[i-1].timestamp;
      if (!Number.isFinite(delta) || delta < 0) {
        firstUntimedRepeatCall ??= i + 1;
        if (Number.isFinite(delta)) reversed = true;
        else missing = true;
      } else {
        timedIntervals++;
        milliseconds += delta;
      }
    }
  }
  const report = {
    calls: calls.length, loops: loops.length, repeats, tokens,
    seconds: missing || reversed ? null : milliseconds / 1000
  };
  if (explainTime) {
    report.timedIntervals = timedIntervals;
    report.firstUntimedRepeatCall = firstUntimedRepeatCall;
    report.firstUntimedRepeatLine = firstUntimedRepeatCall === null ? null : calls[firstUntimedRepeatCall - 1].lineNumber;
    report.timingIssues = [];
    if (missing) report.timingIssues.push("missing");
    if (reversed) report.timingIssues.push("reversed");
  }
  return report;
}

function toolCategory(name) {
  const tool = name.split(/\.|__/).at(-1);
  const words = tool.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/);
  for (const word of words) {
    if (word === "read" || word === "view") return "Read";
    if (word === "grep" || word === "glob" || word === "search") return "Search";
    if (word === "edit" || word === "write" || word === "patch") return "Edit";
    if (word === "bash" || word === "exec" || word === "execute" || word === "shell" || word === "terminal") {
      return "Run";
    }
  }
  return "Other";
}

function categoryBreakdown(calls) {
  const totals = { Read:0, Search:0, Edit:0, Run:0, Other:0 };
  for (const call of calls) totals[toolCategory(call.name)]++;
  return totals;
}

function sessionSources(calls) {
  const sources = new Set();
  for (const call of calls) sources.add(call.source);
  return Array.from(sources);
}

function loopSources(calls, loop) {
  return sessionSources(calls.slice(loop.start, loop.start + loop.width));
}

function argumentTokenTotal(calls) {
  return calls.reduce((total,call) => total + call.tokens,0);
}

function changedRepeats(calls, loop) {
  // Only retry metadata can vary within a near match. Rolling keys can expire
  // between the first pass and a later return to its original arguments.
  let changed = 0;
  for (let offset = loop.width; offset < loop.length; offset++) {
    const original = calls[loop.start + offset % loop.width];
    if (calls[loop.start + offset].metadata !== original.metadata) changed++;
  }
  return changed;
}

function detailedReport(report, calls, loops, near, diagnostics) {
  let measured = 0;
  let firstUntimedRepeatCall = null;
  let firstUntimedRepeatLine = null;
  const issues = new Set();
  const loopDetails = loops.map(loop => {
    const timing = summarize(calls,[loop],true);
    const {repeats,tokens,seconds,timingIssues,timedIntervals} = timing;
    firstUntimedRepeatCall ??= timing.firstUntimedRepeatCall;
    firstUntimedRepeatLine ??= timing.firstUntimedRepeatLine;
    measured += timedIntervals;
    for (const issue of timingIssues) issues.add(issue);
    const changed = near ? changedRepeats(calls,loop) : 0;
    return {
      sources:loopSources(calls,loop), exactRepeats:repeats - changed, changedRepeats:changed,
      firstCall:loop.start + 1, firstRepeatCall:loop.start + loop.width + 1, lastCall:loop.start + loop.length,
      firstLine:calls[loop.start].lineNumber, lastLine:calls[loop.start + loop.length - 1].lineNumber,
      firstPassLines:Array.from({length:loop.width},(_, step) => calls[loop.start + step].lineNumber),
      firstRepeatLine:calls[loop.start + loop.width].lineNumber,
      firstUntimedRepeatCall:timing.firstUntimedRepeatCall, firstUntimedRepeatLine:timing.firstUntimedRepeatLine,
      width:loop.width, passes:loop.count, repeats, tokens, seconds, timingIssues, timedIntervals
    };
  });
  const totalArgumentTokens = argumentTokenTotal(calls);
  const singleStepLoops = loops.filter(loop => loop.width === 1).length;
  const repeatedArgumentTokenShare = totalArgumentTokens ? report.tokens / totalArgumentTokens : null;
  return {
    ...report, diagnostics, firstUntimedRepeatCall, firstUntimedRepeatLine, timedIntervals:measured, timingIssues:[...issues].sort(),
    totalArgumentTokens, repeatedArgumentTokenShare, matchingMode:near ? "near" : "exact",
    singleStepLoops, multiStepLoops:loops.length - singleStepLoops,
    categories:categoryBreakdown(calls), sources:sessionSources(calls), loopDetails
  };
}

function repeatRate(report) {
  return report.calls ? report.repeats / report.calls : 0;
}

function rateDeltaPoints(currentRate, baselineRate) {
  return Math.round((currentRate - baselineRate) * 100000) / 1000;
}

function compareReports(current, baseline) {
  const currentRate = repeatRate(current);
  const baselineRate = repeatRate(baseline);
  const comparison = {
    session: {...current, repeatRate:currentRate},
    baseline: {...baseline, repeatRate:baselineRate},
    repeatDelta: current.repeats - baseline.repeats,
    tokenDelta: current.tokens - baseline.tokens,
    secondsDelta: current.seconds === null || baseline.seconds === null
      ? null : Math.round((current.seconds - baseline.seconds) * 1000) / 1000
  };
  if (current.loopDetails && baseline.loopDetails) {
    comparison.repeatRateDeltaPoints = rateDeltaPoints(currentRate,baselineRate);
  }
  return comparison;
}

if (typeof module !== "undefined") module.exports = { NoSupportedCallsError, parseSession, findLoops, parseChunks, decodeUtf8, summarize, toolCategory, categoryBreakdown, sessionSources, loopSources, argumentTokenTotal, detailedReport, repeatRate, rateDeltaPoints, compareReports };

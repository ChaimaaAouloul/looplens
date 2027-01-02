/* global NoSupportedCallsError */
"use strict";
const byId = id => document.getElementById(id);
const canvas = document.querySelector("canvas");
const colors = { Read:"#92bafa", Search:"#c2a3ff", Edit:"#ff996a", Run:"#67dfc3", Other:"#afb4bb" };
const lightColors = { Read:"#245dae", Search:"#7841bd", Edit:"#ab4315", Run:"#007866", Other:"#465248" };
let palette = colors;
const lime = "#c1fa72";
const forcedColors = window.matchMedia("(forced-colors: active)");
let session;
let lookupReturnTarget = null;
let selected;
let zoomed = false;
let baseline;
const loopSelections = new WeakMap();

function sourceLabel(data) {
  data.sources ??= sessionSources(data.calls);
  return data.sources.join(" + ");
}

function nearLoops(data) {
  if (data.nearLoops) return data.nearLoops;
  // Only calls with retry metadata can acquire a different match.
  // Selections are keyed by array identity, so keep a separate array in each mode.
  data.hasRetryMetadata = data.calls.some(call => call.metadata);
  data.nearLoops = data.hasRetryMetadata
    ? findLoops(data.calls, true)
    : data.loops.slice();
  return data.nearLoops;
}

function activeLoops(data) {
  return byId("near").checked ? nearLoops(data) : data.loops;
}

const reports = new WeakMap();
function aggregateReport(data) {
  const loops = activeLoops(data);
  if (!reports.has(loops)) {
    const {malformed,firstMalformedLine} = data;
    const {calls,loops:count,repeats,tokens,seconds,timedIntervals,firstUntimedRepeatLine,timingIssues} = summarize(data.calls,loops,true);
    const summary = {calls,loops:count,repeats,tokens,seconds,malformed,firstMalformedLine};
    reports.set(loops,{summary,timedIntervals,firstUntimedRepeatLine,timingIssues});
  }
  return reports.get(loops);
}

function formatFraction(value) {
  const percent = new Intl.NumberFormat(document.documentElement.lang, {style:"percent", maximumFractionDigits:1});
  return percent.format(value);
}

function formatDuration(seconds) {
  if (seconds === null) return translate("time unavailable");
  const minutes = Math.floor(seconds / 60);
  const remaining = (seconds % 60).toLocaleString(document.documentElement.lang,{maximumFractionDigits:3});
  return "~" + (minutes ? minutes + " min " : "") + remaining + " s";
}

function timingReasons(issues) {
  return issues.map(issue =>
    translate(issue === "missing" ? "missing timestamps" : "reversed timestamps")).join(", ");
}

function timingCoverage({timedIntervals,summary}) {
  return timedIntervals + " / " + summary.repeats;
}

function replayLocation({firstDuplicateLine,firstDuplicateOriginalLine,firstDuplicateOriginalCall}) {
  if (firstDuplicateLine == null) return "";
  return translate("First duplicate at line ") + firstDuplicateLine +
    translate(" (original at line ") + firstDuplicateOriginalLine +
    translate(", call ") + firstDuplicateOriginalCall + ")";
}

function inputSummary(data, label) {
  if (!data || data.demo) return "";
  const {lines,blankLines,duplicateCalls,timestampedCalls,malformedLines} = data.diagnostics;
  const replay = replayLocation(data.diagnostics);
  let summary = translate(label) + translate("Input lines: ") + lines +
    translate(" · Blank lines: ") + blankLines +
    translate(" · Duplicate calls skipped: ") + duplicateCalls + (replay ? " · " + replay : "") +
    translate(" · Calls with timestamps: ") + timestampedCalls + " / " + data.calls.length;
  const report = aggregateReport(data);
  summary += translate(" · Timed intervals: ") + timingCoverage(report);
  const {firstUntimedRepeatLine,timingIssues} = report;
  if (firstUntimedRepeatLine != null) {
    summary += translate(" · First untimed repeat at line ") + firstUntimedRepeatLine +
      translate(" · Timing issues: ") + timingReasons(timingIssues);
  }
  if (!malformedLines.length) return summary;
  const remaining = data.malformed - malformedLines.length;
  return summary + translate(" · Malformed line numbers: ") + malformedLines.join(", ") +
    (remaining ? translate(" · More malformed lines: ") + remaining : "") +
    translate(" · First error: ") + translate(data.firstMalformedReason);
}

function setSkippedLines(select, lines) {
  select.replaceChildren(...lines.map(line => new Option(String(line))));
}

function showSkippedReasons() {
  function describe(data, selectId, outputId) {
    const line = Number(byId(selectId).value);
    const reason = data?.malformedReasons.get(line);
    const text = reason ? translate(reason) : "";
    const output = byId(outputId);
    if (output.textContent !== text) output.textContent = text;
  }
  describe(session, "skipped-line", "session-reason");
  const selectedLine = byId("skipped-line").value;
  byId("explain-position").textContent = selectedLine ? translate("Line ") + selectedLine : "";
  describe(baseline, "baseline-line", "baseline-reason");
}

function setBaseline(data) {
  baseline = data;
  const lines = data?.diagnostics.malformedLines ?? [];
  // A single error is already explained in the baseline summary.
  byId("baseline-lookup").hidden = lines.length < 2;
  setSkippedLines(byId("baseline-line"), lines.length < 2 ? [] : lines);
  showSkippedReasons();
}

function matchingModeLabel() {
  return translate(byId("near").checked ? "Includes near matches" : "Exact matches only");
}

function compare() {
  const details = byId("diagnostics");
  details.hidden = session.demo && !baseline;
  if (details.hidden) details.open = false;
  byId("session-input").textContent = inputSummary(session,"Session · ");
  byId("find-original").hidden = session.demo || session.diagnostics.firstDuplicateOriginalCall == null;
  byId("replay-location").textContent = session.demo ? "" : replayLocation(session.diagnostics);
  byId("baseline-input").textContent = inputSummary(baseline,"Baseline · ");
  byId("clear").hidden = !baseline;
  byId("export-mode").textContent = matchingModeLabel();
  byId("export-baseline").textContent = baseline ?
    translate("Baseline · ") + sourceLabel(baseline) + " · " + translate("Tool calls") + ": " + baseline.calls.length : "";
  if (!baseline) {
    byId("comparison").textContent = "";
    return;
  }
  const currentReport = aggregateReport(session);
  const previousReport = aggregateReport(baseline);
  const current = currentReport.summary;
  const previous = previousReport.summary;
  const {repeatDelta,tokenDelta,secondsDelta} = compareReports(current,previous);
  const signed = new Intl.NumberFormat(document.documentElement.lang,{signDisplay:"exceptZero"});
  const points = rateDeltaPoints(repeatRate(current),repeatRate(previous));
  const time = secondsDelta === null ? translate("time unavailable") : signed.format(secondsDelta) + " s";
  byId("comparison").textContent = translate("Baseline · ") + sourceLabel(baseline) + " · " +
    previous.calls + translate(" calls · ") + previous.repeats + translate(" repeats · Change ") +
    signed.format(repeatDelta) + translate(" · Repeat rate (current / baseline) ") +
    formatFraction(repeatRate(current)) + " / " + formatFraction(repeatRate(previous)) +
    translate(" · Rate change (percentage points) ") + signed.format(points) +
    translate(" · Estimated change: ") + signed.format(tokenDelta) + translate(" argument tokens · ") + time +
    translate(" · Timed repeats (current, baseline): ") +
    timingCoverage(currentReport) + ", " + timingCoverage(previousReport);
}

function sample() {
  const events = [];
  function add(name, target) {
    const input = name === "Bash" ? { command:target } : { file_path:target };
    const tool = { type:"tool_use", name, input, id:String(events.length) };
    events.push(JSON.stringify({ type:"assistant", message:{ content:[tool] } }));
  }
  function work(n) {
    const names = ["Glob","Read","Read","Edit","Bash","Grep","Read","Write","Bash"];
    for (let i = 0; i < n; i++) {
      const name = names[i % names.length];
      add(name, name === "Bash" ? "npm run lint" : "src/module-" + events.length + ".ts");
    }
  }
  work(18);
  for (let i = 0; i < 5; i++) {
    add("Read","src/auth/session.ts");
    add("Grep","src/auth");
    add("Bash","npm test -- session");
  }
  work(15);
  for (let i = 0; i < 4; i++) add("Bash","git status --short");
  work(13);
  for (let i = 0; i < 3; i++) {
    add("Read","src/router.ts");
    add("Bash","npm run typecheck");
  }
  work(9);
  return events.join("\n");
}

function plot(ctx, width, height, highlight, shades = colors, visible = null, forced = false) {
  const calls = session.calls;
  const start = visible?.start ?? 0;
  const length = visible?.length ?? calls.length;
  const step = width / length;
  if (highlight) {
    if (!forced) {
      ctx.fillStyle = shades === colors ? "#c1fa7214" : "#32630a1a";
      ctx.fillRect(highlight.start * step, 0, highlight.length * step, height);
    }
    ctx.fillStyle = forced ? "Highlight" : shades === colors ? lime : "#32630a";
    ctx.fillRect(highlight.start * step, height - 4, Math.max(2, highlight.length * step), 3);
  }
  const groups = Object.keys(colors);
  // Sample one call per physical pixel when several calls share a column.
  const columns = Math.min(length,width);
  for (let column = 0; column < columns; column++) {
    const i = start + Math.floor(column * length / columns);
    const kind = toolCategory(calls[i].name);
    const size = (height - 18) * [0.46,0.65,0.98,0.8,0.35][groups.indexOf(kind)];
    ctx.fillStyle = forced ? "CanvasText" : shades[kind];
    ctx.fillRect(column * width / columns, (height - size) / 2, Math.max(1,step * 0.76), size);
  }
}

function redraw() {
  const scale = window.devicePixelRatio || 1;
  canvas.width = canvas.clientWidth * scale;
  canvas.height = canvas.clientHeight * scale;
  plot(canvas.getContext("2d"), canvas.width, canvas.height, zoomed ? null : selected,
    palette, zoomed ? selected : null, forcedColors.matches);
}

const zoomCounts = new WeakMap();
function loopCategories(loop) {
  if (!zoomCounts.has(loop)) {
    // Both matching modes preserve tool names across every pass.
    const pattern = session.calls.slice(loop.start,loop.start + loop.width);
    const totals = categoryBreakdown(pattern);
    for (const kind of Object.keys(totals)) totals[kind] *= loop.count;
    zoomCounts.set(loop,totals);
  }
  return zoomCounts.get(loop);
}

function updateTimeline() {
  const button = byId("zoom");
  if (!selected) zoomed = false;
  const scope = byId("export-scope");
  scope.hidden = !zoomed && !session.hasFilters;
  if (zoomed && session.hasFilters) {
    scope.textContent = translate("Downloads cover the entire session, including calls hidden by zoom or filters.");
  } else if (zoomed) {
    scope.textContent = translate("Downloads cover the entire session, including calls outside the zoomed timeline.");
  } else {
    scope.textContent = session.hasFilters ? translate("Downloads cover the entire session, including results hidden by filters.") : "";
  }
  button.disabled = !selected;
  button.setAttribute("aria-pressed", String(zoomed));
  byId("range").textContent = selected
    ? translate(zoomed ? "Zoomed · calls " : "Selected · calls ") + (selected.start + 1) + "–" + (selected.start + selected.length)
    : translate("All calls");
  const totals = zoomed ? loopCategories(selected) : session.categoryCounts;
  Array.from(byId("legend").children).forEach((item,i) => {
    const key = Object.keys(colors)[i];
    item.textContent = translate(key) + " " + totals[key];
  });
  redraw();
}

function showChanges(target, loop, index) {
  const original = session.calls[index];
  const changes = [];
  let count = 0;
  for (let pass = 1; pass < loop.count; pass++) {
    const current = session.calls[index + pass * loop.width];
    // Rolling signature keys expire after 12 calls. Within a near match,
    // only retry metadata can differ from the first pass.
    if (current.metadata === original.metadata) continue;
    count++;
    if (changes.length < 20) changes.push([pass + 1,current]);
  }
  if (!count) return;
  const details = document.createElement("details");
  const summary = document.createElement("summary");
  summary.textContent = translate("Changed arguments · ") + count;
  details.append(summary);
  for (const [pass,call] of [[1,original],...changes]) {
    const line = document.createElement("p");
    const location = session.demo ? "" : " · " + translate("Line ") + call.lineNumber;
    line.textContent = "#" + pass + location + "  " + preview(call.metadata ?? "{}", 500);
    details.append(line);
  }
  if (count > changes.length) details.append(translate("First 20 changes shown"));
  target.append(details);
}

// Loop objects belong to one parsed session and one matching mode.
// Reuse their estimates across filtering, sorting and keyboard selection.
const loopEstimates = new WeakMap();
const changeCounts = new WeakMap();
function countChanges(loop) {
  if (!changeCounts.has(loop)) changeCounts.set(loop,changedRepeats(session.calls,loop));
  return changeCounts.get(loop);
}

function estimateLoop(loop) {
  if (!loopEstimates.has(loop)) loopEstimates.set(loop, summarize(session.calls, [loop], true));
  return loopEstimates.get(loop);
}

function preview(text, limit) {
  if (text.length <= limit) return text;
  // Avoid cutting through a surrogate pair.
  const end = text.codePointAt(limit - 1) > 0xffff ? limit - 1 : limit;
  return text.slice(0, end) + "…";
}

function lineSpan(loop) {
  return session.calls[loop.start + loop.length - 1].lineNumber - session.calls[loop.start].lineNumber + 1;
}

function sourceLines(loop) {
  const first = session.calls[loop.start].lineNumber;
  const last = session.calls[loop.start + loop.length - 1].lineNumber;
  return first === last ? translate("Line ") + first : translate("Lines ") + first + "–" + last;
}

function showAliasMatch(detail, loop) {
  detail.querySelector(".alias-match")?.remove();
  if (!session.query) return;
  // A tool or path can satisfy the filter before it reaches a matching alias.
  const category = byId("category").value;
  let index = Infinity;
  for (let i = loop.start; i < loop.start + loop.width; i++) {
    const step = session.calls[i];
    if (category && toolCategory(step.name) !== category) continue;
    if (step.alias?.includes(session.query)) {
      index = i;
      break;
    }
    const later = findLaterAliasIndex(loop, i, session.query);
    if (later !== undefined) index = Math.min(index, later);
  }
  if (index === Infinity) return;
  const call = session.calls[index];
  const offset = index - loop.start;
  const pass = Math.floor(offset / loop.width) + 1;
  const alias = document.createElement("small");
  alias.className = "step-line alias-match";
  alias.textContent = translate("Matching alias at line ") + call.lineNumber +
    translate(" · Pass ") + pass + " · " + preview(call.loggedName, 100);
  detail.children[offset % loop.width].append(alias);
}

function select(loop) {
  const detail = byId("detail");
  const reuse = loop && loop === selected && detail.lang === document.documentElement.lang;
  selected = loop;
  if (loop) loopSelections.set(session.active,loop);
  Array.from(byId("list").children).forEach((button,i) => {
    const current = session.visible[i] === loop;
    button.setAttribute("aria-pressed", String(current));
    button.tabIndex = current ? 0 : -1;
  });
  if (reuse) {
    showAliasMatch(detail, loop);
    updateTimeline();
    return;
  }
  detail.lang = document.documentElement.lang;
  detail.replaceChildren();
  detail.tabIndex = loop ? 0 : -1;
  detail.scrollTop = 0;
  let empty = session.active.length ? "No loops match these filters." : "No consecutive patterns found.";
  if (!byId("show-near").hidden) empty = "No exact repeats. Some consecutive calls differ only in retry details.";
  byId("note").textContent = loop ? loop.width + (loop.width === 1 ? translate(" step × ") : translate(" steps × ")) + loop.count + translate(" passes · ") +
    (loop.length - loop.width) + translate(loop.length - loop.width === 1 ? " call after the first pass" : " calls after the first pass") : translate(empty);
  if (loop && byId("near").checked) {
    const changed = countChanges(loop);
    byId("note").append(translate(" · Exact repeats: ") + (loop.length - loop.width - changed) +
      translate(" · Changed repeats: ") + changed);
  }
  if (loop && !session.demo) {
    byId("note").append(" · " + sourceLines(loop));
    if (session.sources.length > 1) {
      byId("note").append(" · " + loopSources(session.calls,loop).join(" + "));
    }
  }
  const cost = loop ? estimateLoop(loop) : null;
  byId("loop-estimate").textContent = cost
    ? translate("This loop · ~") + cost.tokens + translate(" argument tokens · ") +
      formatDuration(cost.seconds)
    : "";
  if (cost?.timingIssues.length) {
    byId("loop-estimate").append(" (" + timingReasons(cost.timingIssues) + ")" +
      translate(" · Timed intervals: ") + cost.timedIntervals + " / " + cost.repeats);
    if (!session.demo && cost.firstUntimedRepeatLine != null) {
      byId("loop-estimate").append(translate(" · First untimed repeat at line ") + cost.firstUntimedRepeatLine +
        translate(" (call ") + cost.firstUntimedRepeatCall + ")");
    }
  }
  if (loop) {
    for (let i = loop.start; i < loop.start + loop.width; i++) {
      const call = session.calls[i];
      const row = document.createElement("div");
      const name = document.createElement("b");
      name.textContent = preview(call.name, 100);
      name.style.color = "var(--tool-" + toolCategory(call.name) + ")";
      const target = document.createElement("span");
      target.textContent = preview(call.label, 500);
      if (byId("near").checked) showChanges(target,loop,i);
      row.append(name,target);
      if (!session.demo) {
        const line = document.createElement("small");
        line.className = "step-line";
        line.textContent = translate("Line ") + call.lineNumber;
        row.append(line);
      }
      detail.append(row);
    }
    showAliasMatch(detail, loop);
  }
  updateTimeline();
}

let importError = null;
let reading = null;
let cancellation = "";
function stopReading() {
  reading?.controller.abort();
  reading = null;
}

function cancelPendingImport() {
  cancellation = "";
  if (!reading) return;
  cancellation = reading.comparing ? "Baseline import cancelled." : "Import cancelled.";
  stopReading();
}

function updateFailedImport() {
  const details = byId("failed-import");
  const reasons = importError?.malformedReasons;
  const list = byId("failed-lines");
  list.replaceChildren();
  details.hidden = !reasons || reasons.size < 2;
  if (details.hidden) {
    details.open = false;
    byId("failed-summary").textContent = "";
    return;
  }
  const label = importError.comparing ? "Failed baseline import · errors shown: " : "Failed session import · errors shown: ";
  byId("failed-summary").textContent = translate(label) + reasons.size + " / " + importError.malformed;
  for (const [line,reason] of reasons) {
    const item = document.createElement("li");
    item.textContent = translate("Line ") + line + " · " + translate(reason);
    list.append(item);
  }
}

function activeChooser() {
  return reading && byId(reading.comparing ? "baseline" : "file");
}

function updateStatus() {
  updateFailedImport();
  const encodingFailed = encodingErrors.has(importError?.message);
  byId("encoding-link").hidden = !encodingFailed;
  byId("encoding-return").hidden = !encodingFailed;
  if (encodingFailed) byId("encoding-help").setAttribute("aria-keyshortcuts","Escape");
  else byId("encoding-help").removeAttribute("aria-keyshortcuts");
  byId("cancel").hidden = !reading;
  byId("file").removeAttribute("aria-keyshortcuts");
  byId("baseline").removeAttribute("aria-keyshortcuts");
  activeChooser()?.setAttribute("aria-keyshortcuts","Escape");
  byId("import-progress").hidden = !reading;
  byId("import-progress").setAttribute("aria-label",
    translate(reading?.comparing ? "Baseline bytes read" : "Session bytes read"));
  byId("reset").hidden = session.demo && !baseline;
  const notices = [];
  function warn(data, label) {
    if (!data?.malformed) return;
    notices.push(translate(label) + data.malformed +
      translate(" (first at line ") + data.firstMalformedLine + ") — " + translate(data.firstMalformedReason));
  }
  warn(session, "Skipped malformed lines: ");
  warn(baseline, "Skipped baseline lines: ");
  if (reading) notices.push(translate(reading.comparing ? "Reading baseline…" : "Reading session…"));
  if (cancellation) notices.push(translate(cancellation));
  byId("session-error").textContent = "";
  byId("baseline-error").textContent = "";
  if (importError) {
    let message = translate(importError.message);
    if (importError.firstMalformedLine) {
      message += " " + translate("Line ") + importError.firstMalformedLine + " · " +
        translate(importError.firstMalformedReason) + ".";
    }
    if (importError.comparing) {
      message = translate("Baseline import failed. ") + message;
      if (baseline) message += translate(" Comparison still uses the previous baseline.");
    } else {
      message += translate(" Previous session still displayed.");
    }
    byId(importError.comparing ? "baseline-error" : "session-error").textContent = message;
    notices.push(message);
  }
  byId("status").textContent = notices.join(" · ");
}

function resetFilters() {
  byId("search").value = "";
  byId("category").value = "";
  byId("minimum").value = "1";
  byId("steps").value = "";
  byId("timing").value = "";
  byId("token-minimum").value = "0";
  byId("changes-only").checked = false;
}

function show(result, demo) {
  byId("changes-filter").hidden = !byId("near").checked;
  if (byId("changes-filter").hidden) byId("changes-only").checked = false;
  const sameSession = result === session;
  if (result !== session) {
    zoomed = false;
    resetFilters();
    byId("sort").value = "position";
    byId("lookup-unit").value = "line";
    lookupReturnTarget = null;
    byId("source-line").value = "";
    clearLookupFeedback();
    const skipped = result.diagnostics.malformedLines;
    byId("skipped-lookup").hidden = demo || !skipped.length;
    setSkippedLines(byId("skipped-line"), skipped);
  }
  session = result;
  if (!sameSession) showSkippedReasons();
  session.demo = demo;
  byId("line-lookup").hidden = demo;
  updateLookupLabel();
  const spanSort = byId("sort").querySelector('option[value="span"]');
  spanSort.hidden = demo;
  spanSort.disabled = demo;
  const {calls} = session;
  const loops = activeLoops(session);
  byId("show-near").hidden = demo || loops.length > 0 || byId("near").checked || !nearLoops(session).length;
  const previous = sameSession
    ? (session.active === loops ? selected : loopSelections.get(loops) ?? selected)
    : null;
  const report = aggregateReport(session).summary;
  compare();
  session.totalArgumentTokens ??= argumentTokenTotal(calls);
  const share = session.totalArgumentTokens
    ? formatFraction(report.tokens / session.totalArgumentTokens) : translate("unavailable");
  byId("estimate").textContent = translate("Estimated repeat cost · ~") + report.tokens +
    translate(" argument tokens · ") + formatDuration(report.seconds) +
    translate(" · Share of argument tokens: ") + share;
  updateStatus();
  byId("name").textContent = (demo ? translate("Demo · ") : "") + sourceLabel(session);
  byId("total").textContent = calls.length;
  byId("count").textContent = loops.length;
  byId("repeats").textContent = report.repeats;
  byId("rate").textContent = translate("Repeat rate · ") + formatFraction(repeatRate(report));
  session.categoryCounts ??= categoryBreakdown(calls);
  session.active = loops;
  filterLoops(previous);

}

function matchesTiming({timedIntervals, repeats, timingIssues}, timing) {
  if (timing === "measured") return timedIntervals === repeats;
  if (timing === "unavailable") return timedIntervals < repeats;
  if (timing === "partial") return timedIntervals > 0 && timedIntervals < repeats;
  if (timing === "none") return timedIntervals === 0;
  return timingIssues.includes(timing);
}

// Exact and near loops can share a first call but cover different passes.
const repeatedAliases = new WeakMap();
function findLaterAliasIndex(loop, index, query) {
  const first = session.calls[index];
  if (first.source !== "GitHub Copilot") return;
  if (loop.count === 2) {
    const next = session.calls[index + loop.width];
    return next.alias?.includes(query) ? index + loop.width : undefined;
  }
  let steps = repeatedAliases.get(loop);
  if (!steps) {
    steps = [];
    repeatedAliases.set(loop, steps);
  }
  const step = index - loop.start;
  let aliases = steps[step];
  if (!aliases) {
    const names = new Map();
    for (let i = index + loop.width; i < loop.start + loop.length; i += loop.width) {
      const alias = session.calls[i].alias;
      if (alias && alias !== first.alias && !names.has(alias)) names.set(alias, i);
    }
    aliases = [...names.values()];
    steps[step] = aliases;
  }
  return aliases.find(i => session.calls[i].alias.includes(query));
}

function filterLoops(previous = null) {
  const query = byId("search").value.trim().toLowerCase().normalize();
  session.query = query;
  // JSON previews escape literal quotes and backslashes in pasted commands.
  const escapedQuery = /["\\]/.test(query) ? JSON.stringify(query).slice(1,-1) : "";
  const pathQuery = /[\\/]/.test(query) ? query.replaceAll("\\", "/") : "";
  const category = byId("category").value;
  const includeMetadata = byId("near").checked && session.hasRetryMetadata;
  const minimum = Number(byId("minimum").value);
  const steps = byId("steps").value;
  const timing = byId("timing").value;
  const tokenMinimum = Number(byId("token-minimum").value);
  const changesOnly = byId("changes-only").checked;
  const allLoops = !changesOnly && minimum === 1 && !steps && !tokenMinimum && !timing && !category && !query;
  byId("clear-filters").disabled = allLoops && !byId("search").value;
  session.hasFilters = !allLoops;
  const sort = byId("sort").value;
  // Sorted views need their own array so they never reorder the parsed session.
  const unfiltered = allLoops && sort === "position";
  session.filtered = unfiltered ? session.active : session.active.filter(loop => {
    if (steps === "single" && loop.width !== 1) return false;
    if (steps === "multiple" && loop.width === 1) return false;
    if (loop.length - loop.width < minimum) return false;
    if (changesOnly && !countChanges(loop)) return false;
    if (tokenMinimum && estimateLoop(loop).tokens < tokenMinimum) return false;
    if (timing && !matchesTiming(estimateLoop(loop), timing)) return false;
    if (!query && !category) return true;
    const end = loop.start + (query && includeMetadata ? loop.length : loop.width);
    for (let i = loop.start; i < end; i++) {
      const call = session.calls[i];
      if (category && toolCategory(call.name) !== category) continue;
      if (!query || call.alias?.includes(query)) return true;
      const text = (call.name + " " + call.label).toLowerCase().normalize();
      if (includeMetadata && call.metadata) {
        const metadata = call.metadata.toLowerCase().normalize();
        if (metadata.includes(query) || (escapedQuery && metadata.includes(escapedQuery))) return true;
      }
      if (text.includes(query) ||
          (escapedQuery && call.jsonLabel && text.includes(escapedQuery)) ||
          (pathQuery && call.isPath && text.replaceAll("\\", "/").includes(pathQuery))) return true;
      if (!includeMetadata && findLaterAliasIndex(loop, i, query) !== undefined) return true;
    }
    return false;
  });
  if (sort === "span") {
    session.filtered.sort((a,b) => lineSpan(b) - lineSpan(a) || a.start - b.start);
  }
  if (sort === "passes") {
    session.filtered.sort((a,b) => b.count - a.count || a.start - b.start);
  }
  if (sort === "width") {
    session.filtered.sort((a,b) => b.width - a.width || a.start - b.start);
  }
  if (sort === "repeats") {
    session.filtered.sort((a,b) => (b.length - b.width) - (a.length - a.width) || a.start - b.start);
  }
  if (sort === "tokens") {
    session.filtered.sort((a,b) => estimateLoop(b).tokens - estimateLoop(a).tokens || a.start - b.start);
  }
  if (sort === "time") {
    session.filtered.sort((a,b) =>
      (estimateLoop(b).seconds ?? -1) - (estimateLoop(a).seconds ?? -1) || a.start - b.start);
  }
  const cost = byId("filtered-cost");
  const firstGap = byId("first-gap");
  firstGap.hidden = session.demo || reports.get(session.active).firstUntimedRepeatLine == null;
  cost.hidden = allLoops;
  cost.textContent = "";
  if (!allLoops) {
    let repeats = 0;
    let tokens = 0;
    let timedIntervals = 0;
    for (const loop of session.filtered) {
      const estimate = estimateLoop(loop);
      repeats += estimate.repeats;
      tokens += estimate.tokens;
      timedIntervals += estimate.timedIntervals;
    }
    firstGap.hidden = session.demo || timedIntervals === repeats;
    cost.textContent = translate("Filtered repeats · ") + repeats + " · ~" +
      tokens + translate(" argument tokens");
    if (repeats) {
      cost.textContent += translate(" · Timed intervals: ") + timedIntervals + " / " + repeats;
    }
  }
  const index = previous ? session.filtered.findIndex(loop => loop.start === previous.start) : -1;
  const position = Math.max(0, index);
  renderPage(Math.floor(position / 100) * 100, position % 100);
  if (byId("line-feedback").textContent) locatePosition(false);
}

function renderPage(offset, position = 0) {
  const loops = session.filtered;
  session.offset = offset;
  byId("list").replaceChildren();
  if (!loops.length) byId("list").textContent = translate("None");
  session.visible = loops.slice(offset, offset + 100);
  const sort = byId("sort").value;
  for (const loop of session.visible) {
    const button = document.createElement("button");
    button.textContent = translate("Calls ") + (loop.start + 1) + "–" + (loop.start + loop.length);
    const count = document.createElement("span");
    count.textContent = loop.count + "×";
    button.append(count);
    if (sort === "span") {
      const range = document.createElement("small");
      range.textContent = sourceLines(loop);
      button.append(range);
    }
    if (sort === "tokens" || sort === "time") {
      const {tokens,seconds} = estimateLoop(loop);
      const metric = document.createElement("small");
      metric.textContent = sort === "tokens" ? "~" + tokens + translate(" argument tokens") :
        formatDuration(seconds);
      button.append(metric);
    }
    if (!session.demo && sort !== "span") button.setAttribute("aria-description",sourceLines(loop));
    button.onclick = () => select(loop);
    byId("list").append(button);
  }
  const end = offset + session.visible.length;
  byId("pages").hidden = loops.length <= 100;
  byId("previous").disabled = offset === 0;
  byId("next").disabled = end === loops.length;
  const range = session.visible.length === 1 ? String(end) : (offset + 1) + "–" + end;
  const count = loops.length > 100 ? range + " / " + loops.length : String(loops.length);
  byId("limited").textContent = translate("Matching loops · ") + count;
  const list = byId("list");
  list.scrollTop = 0;
  select(session.visible[position]);
  if (position > 0) {
    // Scroll only the results, keeping the sort control in place.
    const item = list.children[position].getBoundingClientRect();
    const bounds = list.getBoundingClientRect();
    list.scrollTop = Math.ceil(Math.max(0, item.bottom - bounds.bottom));
  }
}

function updateLookupLabel() {
  const unit = byId("lookup-unit").selectedOptions[0];
  byId("source-line").setAttribute("aria-label",unit.textContent);
}

function spansPosition(loop,position,byCall) {
  const start = loop.start;
  const end = start + loop.length;
  if (byCall) return start < position && position <= end;
  return session.calls[start].lineNumber <= position && position <= session.calls[end - 1].lineNumber;
}

// Session-order loops do not overlap in call positions. Multiple loops
// can end on the same line, so find the first possible end, including ties.
function positionIndex(loops,position,byCall = false) {
  let low = 0;
  let high = loops.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    const loop = loops[mid];
    const lastCall = loop.start + loop.length;
    const end = byCall ? lastCall : session.calls[lastCall - 1].lineNumber;
    if (end < position) low = mid + 1;
    else high = mid;
  }
  return low < loops.length && spansPosition(loops[low],position,byCall) ? low : -1;
}

function hideLookupActions() {
  byId("lookup-original").hidden = true;
  byId("lookup-near").hidden = true;
  byId("lookup-clear").hidden = true;
}

function clearLookupFeedback() {
  byId("line-feedback").textContent = "";
  hideLookupActions();
}

function locatePosition(navigate) {
  hideLookupActions();
  const byCall = byId("lookup-unit").value === "call";
  const feedback = byId("line-feedback");
  const digits = byId("source-line").value.trim();
  const position = Number(digits);
  if (!/^\d+$/.test(digits) || !Number.isSafeInteger(position) || position < 1) {
    feedback.textContent = translate(byCall ? "Enter a positive whole call number." : "Enter a positive whole line number.");
    return;
  }
  if (position > (byCall ? session.calls.length : session.diagnostics.lines)) {
    feedback.textContent = translate(byCall ? "That call is outside this session." : "That line is outside this file.");
    return;
  }
  if (!byCall && session.malformedReasons.has(position)) {
    feedback.textContent = translate("Skipped malformed line") + " — " + translate(session.malformedReasons.get(position));
    return;
  }
  function describeMatch(message) {
    feedback.textContent = translate(message).replace("{position}",position);
  }

  let match = -1;
  if (byId("sort").value === "position") {
    match = positionIndex(session.filtered,position,byCall);
  } else if (byCall || session.filtered.length === session.active.length) {
    // A call belongs to at most one loop. A shared line can have several
    // matches, so a filtered line lookup still needs the earliest visible one.
    const index = positionIndex(session.active,position,byCall);
    if (index !== -1) match = session.filtered.indexOf(session.active[index]);
  } else {
    session.filtered.forEach((loop,index) => {
      if (match !== -1 && session.filtered[match].start < loop.start) return;
      if (spansPosition(loop,position,false)) match = index;
    });
  }
  if (match === -1) {
    const hidden = session.filtered.length < session.active.length &&
      positionIndex(session.active,position,byCall) !== -1;
    if (hidden) {
      byId("lookup-clear").hidden = false;
      describeMatch(byCall
        ? "A loop contains call {position}. Change the filters to see it."
        : "A loop spans line {position}. Change the filters to see it.");
    } else if (!byId("near").checked && positionIndex(nearLoops(session),position,byCall) !== -1) {
      byId("lookup-near").hidden = false;
      describeMatch(byCall
        ? "A near match contains call {position}. Turn on Include near matches."
        : "A near match spans line {position}. Turn on Include near matches.");
    } else if (!byCall && position === session.diagnostics.firstDuplicateLine) {
      feedback.textContent = translate("No loop spans that line.") + " " + replayLocation(session.diagnostics);
      byId("lookup-original").hidden = false;
    } else if (byCall && position === session.diagnostics.firstDuplicateOriginalCall) {
      feedback.textContent = replayLocation(session.diagnostics) + ". " +
        translate("The original call is outside any loop. LoopLens skips duplicate IDs when counting repeats.");
    } else {
      feedback.textContent = translate(byCall ? "No loop contains that call." : "No loop spans that line.");
      const {malformedLines} = session.diagnostics;
      if (!byCall && session.malformed > malformedLines.length && position > malformedLines.at(-1)) {
        feedback.textContent += " " + translate("Only the first 20 errors have saved reasons. Fix earlier errors and reopen the file to check later lines.");
      }
    }
    return;
  }
  if (!navigate) {
    describeMatch(byCall
      ? "A loop contains call {position}. Choose Find loop to select it."
      : "A loop spans line {position}. Choose Find loop to select it.");
    return;
  }
  feedback.textContent = "";
  focusResult(match);
}

function focusResult(match) {
  renderPage(Math.floor(match / 100) * 100, match % 100);
  byId("list").children[match % 100].focus();
}

// Use a reader because some browsers have streams without async iteration.
async function* readFileChunks(file, signal) {
  const reader = file.stream().getReader();
  const cancel = () => reader.cancel().catch(() => {});
  signal.addEventListener("abort",cancel,{once:true});
  let bytes = 0;
  let lastYield = performance.now();
  try {
    while (!signal.aborted) {
      const {value,done} = await reader.read();
      if (done || signal.aborted) return;
      bytes += value.byteLength;
      byId("import-progress").value = bytes;
      yield value;
      if (performance.now() - lastYield >= 32) {
        await new Promise(resolve => setTimeout(resolve,0));
        lastYield = performance.now();
      }
    }
  } finally {
    signal.removeEventListener("abort",cancel);
    await cancel();
    reader.releaseLock();
  }
}

const encodingErrors = new Set([
  "Invalid UTF-8. UTF-16 byte order mark detected. Save a copy as UTF-8.",
  "Invalid UTF-8. UTF-32 byte order mark detected. Save a copy as UTF-8.",
  "Invalid UTF-8. The file ends mid-character. Export the complete log again.",
  "Invalid UTF-8. Choose a UTF-8 JSONL file."
]);
const knownImportErrors = new Set([
  "Choose a file up to 256 MiB.",
  "This ZIP archive appears empty. Choose the original JSONL file or export the session again.",
  "ZIP archive detected. Extract the archive locally and select one JSONL file.",
  "Gzip header detected. Decompress the file locally and choose the extracted JSONL file.",
  ...encodingErrors
]);

async function load(file, comparing = false) {
  if (!file) return;
  stopReading();
  const controller = new AbortController();
  const {signal} = controller;
  reading = {controller,comparing};
  importError = null;
  cancellation = "";
  byId("import-progress").max = file.size || 1;
  byId("import-progress").value = 0;
  updateStatus();
  try {
    if (file.size > 256 * 1024 * 1024) throw new Error("Choose a file up to 256 MiB.");
    const chunks = readFileChunks(file,signal);
    const result = await parseChunks(decodeUtf8(chunks), () => !signal.aborted);
    if (signal.aborted || !result) return;
    if (comparing) {
      setBaseline(result);
      compare();
    } else {
      show(result, false);
    }
  } catch (error) {
    if (!signal.aborted) {
      if (error instanceof NoSupportedCallsError) {
        const {message,firstMalformedLine,firstMalformedReason,malformed,malformedReasons} = error;
        importError = {message,comparing,firstMalformedLine,firstMalformedReason,malformed,malformedReasons};
      } else {
        const message = knownImportErrors.has(error?.message) ? error.message : "Could not read the file. Select it again.";
        importError = {message,comparing};
      }
    }
  } finally {
    if (!signal.aborted) {
      reading = null;
      updateStatus();
    }
  }
}

function saveJson(details) {
  function reportFor(data) {
    const {summary} = aggregateReport(data);
    return details ? detailedReport(summary,data.calls,activeLoops(data),byId("near").checked,data.diagnostics) : summary;
  }
  const current = reportFor(session);
  const result = baseline ? compareReports(current,reportFor(baseline)) : {session:current};
  const blob = new Blob([JSON.stringify(result) + "\n"],{type:"application/json"});
  const link = document.createElement("a");
  link.download = details ? "looplens-loops.json" : "looplens.json";
  link.href = URL.createObjectURL(blob);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href),1000);
}

byId("save-json").onclick = () => saveJson(false);
byId("save-loops").onclick = () => saveJson(true);

byId("save").onclick = () => {
  const image = document.createElement("canvas");
  image.width = 1200;
  image.height = 630;
  const ctx = image.getContext("2d");
  ctx.fillStyle = "#101214";
  ctx.fillRect(0,0,1200,630);
  ctx.fillStyle = lime;
  ctx.font = "bold 46px sans-serif";
  ctx.fillText(translate("LoopLens   /   Agent session"),60,85);
  ctx.font = "24px sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(matchingModeLabel(),1140,85,440);
  ctx.textAlign = "left";
  ["total","count","repeats"].forEach((id,i) => {
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 72px sans-serif";
    ctx.fillText(byId(id).textContent,60 + i*360,212);
    ctx.font = "26px monospace";
    ctx.fillText([translate("Tool calls"),translate("Loops"),translate("Repeated calls")][i],60 + i*360,255);
  });
  ctx.font = "22px sans-serif";
  Object.entries(colors).forEach(([kind, color], i) => {
    const x = 60 + i * 216;
    ctx.fillStyle = color;
    ctx.fillRect(x,570,18,18);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(translate(kind),x + 28,587,180);
  });
  ctx.translate(60,315);
  plot(ctx,1080,235,false);
  const link = document.createElement("a");
  link.download = "looplens.png";
  link.href = image.toDataURL();
  link.click();
};

for (const [kind,color] of Object.entries(colors)) {
  document.documentElement.style.setProperty("--tool-" + kind,color);
  byId("category").add(new Option(kind,kind));
  const item = document.createElement("span");
  item.style.setProperty("--color","var(--tool-" + kind + ")");
  item.textContent = kind;
  byId("legend").append(item);
}
function openImportHelp(event) {
  event.preventDefault();
  const help = byId("session-help");
  help.open = true;
  const target = event.currentTarget.hash === "#encoding-help" ? byId("encoding-help") : help.querySelector("summary");
  target.focus();
  target.scrollIntoView();
}
byId("formats-link").onclick = openImportHelp;
byId("encoding-link").onclick = openImportHelp;
function toggleViewerLanguage() {
  const list = byId("list");
  const detail = byId("detail");
  const listScroll = list.scrollTop;
  const detailScroll = detail.scrollTop;
  const focusedResult = Array.from(list.children).indexOf(document.activeElement);
  const focusedChange = Array.from(detail.querySelectorAll("summary")).indexOf(document.activeElement);
  const expanded = Array.from(detail.querySelectorAll("details"), item => item.open);
  switchLanguage();
  showSkippedReasons();
  for (const option of byId("category").options) {
    if (option.value) option.textContent = translate(option.value);
  }
  show(session,session.demo);
  detail.querySelectorAll("details").forEach((item,i) => {
    item.open = expanded[i];
  });
  list.scrollTop = listScroll;
  detail.scrollTop = detailScroll;
  if (focusedResult >= 0) list.children[focusedResult]?.focus();
  if (focusedChange >= 0) detail.querySelectorAll("summary")[focusedChange]?.focus();
}
byId("language").onclick = () => {
  toggleViewerLanguage();
  // Keep bookmarks in sync without adding a Back step or changing the host demo.
  if (window === window.top) {
    window.history.replaceState(window.history.state, "", "#" + document.documentElement.lang);
  }
};
window.addEventListener("hashchange", () => {
  const {hash} = window.location;
  if (hash && hash !== "#fr" && hash !== "#en") return;
  const language = hash === "#fr" ? "fr" : "en";
  if (document.documentElement.lang !== language) toggleViewerLanguage();
});
byId("theme").onclick = () => {
  const light = document.documentElement.classList.toggle("light");
  byId("theme").setAttribute("aria-pressed", String(light));
  palette = light ? lightColors : colors;
  for (const [kind,color] of Object.entries(palette)) {
    document.documentElement.style.setProperty("--tool-" + kind,color);
  }
  redraw();
};
byId("zoom").onclick = () => {
  zoomed = !zoomed;
  updateTimeline();
};
function movePage(direction, position = 0) {
  const offset = session.offset + direction * 100;
  if (offset < 0 || offset >= session.filtered.length) return;
  const index = Math.min(position, session.filtered.length - offset - 1);
  renderPage(offset, index);
  byId("list").children[index].focus();
}

byId("list").onkeydown = event => {
  if (event.isComposing || event.defaultPrevented) return;
  if (event.key === "Enter" && event.target === selectedResult()) {
    event.preventDefault();
    byId("detail").focus();
    return;
  }
  const current = session.visible.indexOf(selected);
  const last = session.visible.length - 1;
  if (last >= 0 && (event.ctrlKey || event.metaKey) && (event.key === "Home" || event.key === "End")) {
    event.preventDefault();
    const destination = event.key === "Home" ? 0 : session.filtered.length - 1;
    focusResult(destination);
    return;
  }
  if (event.key === "PageUp" || event.key === "PageDown") {
    event.preventDefault();
    movePage(event.key === "PageUp" ? -1 : 1, current);
    return;
  }
  const target = {
    ArrowDown: Math.min(last,current + 1),
    ArrowUp: Math.max(0,current - 1),
    Home: 0,
    End: last
  };
  if (!Object.hasOwn(target,event.key) || last < 0) return;
  event.preventDefault();
  const index = target[event.key];
  select(session.visible[index]);
  byId("list").children[index].focus();
};
function returnToImport(event) {
  if (event.key !== "Escape" || event.isComposing || event.defaultPrevented) return;
  if (!importError) return;
  if (event.currentTarget.id === "encoding-help" && byId("encoding-link").hidden) return;
  event.preventDefault();
  byId("failed-import").open = false;
  byId(importError.comparing ? "baseline" : "file").focus();
}
byId("failed-summary").onkeydown = returnToImport;
byId("encoding-help").onkeydown = returnToImport;
byId("detail").onkeydown = event => {
  if (event.key !== "Escape" || event.isComposing || event.defaultPrevented) return;
  event.preventDefault();
  selectedResult()?.focus();
};
byId("previous").onclick = () => movePage(-1);
byId("next").onclick = () => movePage(1);
byId("first-gap").onclick = () => {
  const loops = session.filtered;
  // The full session is already indexed by source line. Check ties because
  // several loops can share a physical line. Other views follow their own order.
  const start = loops === session.active
    ? positionIndex(loops,reports.get(loops).firstUntimedRepeatLine)
    : 0;
  for (let i = start; i >= 0 && i < loops.length; i++) {
    if (estimateLoop(loops[i]).timingIssues.length) {
      focusResult(i);
      return;
    }
  }
};
function lookupFromDetails(unit, position) {
  byId("lookup-unit").value = unit;
  updateLookupLabel();
  const input = byId("source-line");
  input.value = position;
  locatePosition(true);
  if (byId("line-feedback").textContent) {
    lookupReturnTarget = byId(unit === "line" ? "skipped-line" : "find-original");
    input.focus();
  }
}
function findOriginalCall() {
  lookupFromDetails("call", session.diagnostics.firstDuplicateOriginalCall);
}
byId("find-original").onclick = findOriginalCall;
byId("lookup-original").onclick = findOriginalCall;
byId("explain-line").onclick = () => lookupFromDetails("line", byId("skipped-line").value);
byId("lookup-unit").onchange = () => {
  updateLookupLabel();
  clearLookupFeedback();
};
byId("lookup-near").onclick = () => {
  byId("near").click();
  locatePosition(true);
  if (byId("line-feedback").textContent) byId("source-line").focus();
};
byId("line-lookup").onsubmit = event => {
  event.preventDefault();
  locatePosition(true);
};
byId("source-line").onblur = () => { lookupReturnTarget = null; };
byId("source-line").oninput = () => {
  lookupReturnTarget = null;
  clearLookupFeedback();
};
byId("source-line").onkeydown = event => {
  if (event.key !== "Escape" || event.isComposing || event.defaultPrevented) return;
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  event.target.value = "";
  clearLookupFeedback();
  if (byId("diagnostics").open) lookupReturnTarget?.focus();
};
byId("skip-results").onclick = () => {
  byId("loop-title").scrollIntoView();
  byId("search").focus({preventScroll:true});
};
function clearFilters() {
  resetFilters();
  filterLoops(selected);
}
byId("lookup-clear").onclick = () => {
  clearFilters();
  locatePosition(true);
};
byId("clear-filters").onclick = () => {
  clearFilters();
  byId("search").focus();
};
document.addEventListener("keydown", event => {
  if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey) return;
  if (event.key !== "/" || !(event.ctrlKey || event.metaKey)) return;
  if (event.target.isContentEditable || event.target.matches("input, textarea, select")) return;
  event.preventDefault();
  byId("search").focus();
});
function selectedResult() {
  return byId("list").querySelector('[aria-pressed="true"]');
}

byId("search").onkeydown = event => {
  if (event.isComposing) return;
  if (event.key === "Enter") {
    event.preventDefault();
    selectedResult()?.focus();
    return;
  }
  if (event.key !== "Escape" || !event.target.value) return;
  event.preventDefault();
  event.target.value = "";
  filterLoops(selected);
};
byId("search").oninput = () => filterLoops(selected);
byId("category").onchange = () => filterLoops(selected);
byId("changes-only").onchange = () => filterLoops(selected);
byId("steps").onchange = () => filterLoops(selected);
byId("timing").onchange = () => filterLoops(selected);
byId("token-minimum").onchange = () => filterLoops(selected);
byId("minimum").onchange = () => filterLoops(selected);
byId("sort").onchange = () => filterLoops(selected);
byId("show-near").onclick = () => {
  byId("near").click();
  (selectedResult() || byId("clear-filters")).focus();
};
byId("near").onchange = () => show(session, session.demo);
byId("skipped-line").onchange = showSkippedReasons;
byId("baseline-line").onchange = showSkippedReasons;
byId("baseline").onchange = event => {
  load(event.target.files[0], true);
  event.target.value = "";
};
byId("clear").onclick = () => {
  if (reading?.comparing) stopReading();
  setBaseline(null);
  if (cancellation === "Baseline import cancelled.") cancellation = "";
  if (importError?.comparing) importError = null;
  updateStatus();
  compare();
  byId("baseline").focus();
};
byId("file").onchange = event => {
  load(event.target.files[0]);
  event.target.value = "";
};
window.ondragover = event => {
  event.preventDefault();
  document.body.classList.add("drag");
};
window.ondragleave = () => document.body.classList.remove("drag");
window.ondrop = event => {
  event.preventDefault();
  document.body.classList.remove("drag");
  const files = event.dataTransfer.files;
  if (files.length > 1) {
    cancelPendingImport();
    importError = {message:"Drop one session file at a time. Use Compare file to add a baseline.",comparing:false};
    updateStatus();
    return;
  }
  load(files[0]);
};
function cancelFromChooser(event) {
  if (event.key !== "Escape" || event.isComposing || event.defaultPrevented) return;
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.currentTarget !== activeChooser()) return;
  event.preventDefault();
  byId("cancel").click();
}
byId("file").onkeydown = cancelFromChooser;
byId("baseline").onkeydown = cancelFromChooser;
byId("cancel").onclick = () => {
  const chooser = activeChooser();
  if (!chooser) return;
  cancelPendingImport();
  importError = null;
  updateStatus();
  chooser.focus();
};

byId("reset").onclick = () => {
  byId("demo").click();
  byId("demo").focus();
};

byId("demo").onclick = () => {
  stopReading();
  setBaseline(null);
  cancellation = "";
  importError = null;
  show(parseSession(sample()), true);
};
if (window.location.hash === "#fr") switchLanguage();
show(parseSession(sample()), true);
window.addEventListener("resize",redraw);
forcedColors.addEventListener("change",redraw);

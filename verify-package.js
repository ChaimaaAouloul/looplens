const {checkMcpReplay, checkCopilotAliases} = require("./mcp-replay");
const {checkDemoKeyboard} = require("./demo-keyboard");
const { chromium, expect } = require("@playwright/test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { readdir, readFile } = require("node:fs/promises");
const { basename, join, resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
const { setTimeout: delay } = require("node:timers/promises");

async function checkFragments(page, root, viewer) {
  const targets = new Map();
  const links = [];
  for (const file of ["index.html", "fr.html", "guide.html", "guide-fr.html"]) {
    const url = pathToFileURL(join(root, file)).href;
    await page.goto(url);
    const ids = await page.locator("[id]").evaluateAll(nodes => nodes.map(node => node.id));
    targets.set(url, new Set(ids));
    const anchors = await page.locator("a[href]").evaluateAll(nodes =>
      nodes.filter(node => node.protocol === "file:" && node.hash).map(node => node.href)
    );
    for (const href of anchors) links.push({file, href});
  }
  for (const {file, href} of links) {
    // The standalone viewer interprets #fr as a language setting.
    if (href === viewer + "#fr") continue;
    const url = new URL(href);
    const id = decodeURIComponent(url.hash.slice(1));
    url.hash = "";
    assert.ok(targets.get(url.href)?.has(id), file + " has a broken link to " + href);
  }
}

async function checkLanguageLinks(page, root) {
  for (const [source, target, fragment] of [
    ["index.html", "fr.html", "#demo"],
    ["fr.html", "index.html", "#faq"],
    ["guide.html", "guide-fr.html", "#examples"],
    ["guide.html", "guide-fr.html", "#copilot-mcp"],
    ["guide-fr.html", "guide.html", "#copilot-mcp"],
    ["guide-fr.html", "guide.html", "#exit-codes"]
  ]) {
    await page.goto(pathToFileURL(join(root, source)).href + fragment);
    const link = page.locator("header .language");
    assert.equal(await link.getAttribute("href"), target + fragment, source + " language link");
    await link.press("Enter");
    await expect(page).toHaveURL(pathToFileURL(join(root, target)).href + fragment);
    await expect(page.locator(fragment)).toBeInViewport();
    await expect(page.locator(fragment)).toBeFocused();
  }
  console.log("Offline language links focus translated demo, FAQ, sample and CLI sections");
}

async function checkSkippedLineSelectors(page, sample, french) {
  const lines = (await readFile(sample, "utf8")).split("\n");
  assert.equal(lines[2].trim(), "", "The recovery exercise needs a blank third line");
  lines[2] = "null";
  const copy = {name:"two-errors.jsonl", mimeType:"application/json", buffer:Buffer.from(lines.join("\n"))};
  const invalidEvent = french ? "Champs d’événement ou d’outil invalides" : "Invalid event or tool fields";
  const file = page.locator("#file");
  const position = page.locator("#source-line");
  const feedback = page.locator("#line-feedback");
  await file.setInputFiles(copy);
  const skipped = page.getByLabel(french ? "Ligne ignorée de la session" : "Skipped session line");
  await expect(skipped.locator("option")).toHaveText(["2", "3"]);
  await skipped.press("ArrowDown");
  await expect(skipped).toBeFocused();
  await expect(skipped).toHaveAccessibleDescription(invalidEvent);
  await expect(position).toHaveValue("");
  await skipped.press("Tab");
  const explain = page.getByRole("button", {name:french ? "Expliquer la ligne" : "Explain line"});
  await expect(explain).toBeFocused();
  await explain.press("Enter");
  await expect(position).toBeFocused();
  await expect(position).toHaveValue("3");
  await expect(feedback).toContainText(invalidEvent);
  await position.press("Escape");
  await expect(skipped).toBeFocused();
  await expect(skipped).toHaveValue("3");
  await expect(position).toHaveValue("");
  await expect(feedback).toBeEmpty();

  await file.setInputFiles(sample);
  await expect(skipped.locator("option")).toHaveText(["2"]);
  await explain.press("Enter");
  const invalidJson = french ? "Ligne JSON invalide" : "Invalid JSON line";
  await expect(feedback).toContainText(invalidJson);
  // Keep one baseline call so a swapped session count is detectable after Escape.
  await page.locator("#baseline").setInputFiles({
    ...copy, buffer:Buffer.from(lines.slice(0,3).join("\n"))
  });
  const baseline = page.getByLabel(french ? "Ligne ignorée de la référence" : "Skipped baseline line");
  await expect(baseline.locator("option")).toHaveText(["2", "3"]);
  await baseline.press("ArrowDown");
  await expect(baseline).toHaveAccessibleDescription(invalidEvent);
  await expect(page.locator("#baseline-reason")).toHaveText(invalidEvent);
  // Try replacing the comparison with only the two malformed records.
  const rejected = {
    name:"rejected.jsonl", mimeType:"application/json", buffer:Buffer.from(lines.slice(1,3).join("\n"))
  };
  const baselineInput = page.locator("#baseline");
  await baselineInput.setInputFiles(rejected);
  await expect(page.locator("#status")).toContainText(french ?
    "La comparaison utilise toujours la référence précédente." : "Comparison still uses the previous baseline.");
  const summary = page.locator("#failed-summary");
  await expect(summary).toHaveText(french ?
    "Échec de l’import de la référence · erreurs affichées : 2 / 2" : "Failed baseline import · errors shown: 2 / 2");
  await summary.press("Enter");
  await expect(summary).toBeFocused();
  const errors = page.locator("#failed-lines li");
  const line = french ? "Ligne " : "Line ";
  await expect(errors.first()).toBeVisible();
  await expect(errors).toHaveText([line + "1 · " + invalidJson, line + "2 · " + invalidEvent]);
  await summary.press("Escape");
  await expect(baselineInput).toBeFocused();
  const retainedBaseline = french ? "Référence · Anthropic Messages · Appels d’outils: 1" :
    "Baseline · Anthropic Messages · Tool calls: 1";
  await expect(baselineInput).toHaveAccessibleDescription(french ?
    /référence précédente\. Référence · Anthropic Messages · Appels d’outils: 1$/ :
    /previous baseline\. Baseline · Anthropic Messages · Tool calls: 1$/);
  await expect(page.locator("#clear")).toHaveAccessibleDescription(retainedBaseline);
  await expect(errors.first()).toBeHidden();
  await expect(baseline).toHaveValue("3");
  await expect(baseline).toHaveAccessibleDescription(invalidEvent);
  await expect(skipped).toHaveAccessibleDescription(invalidJson);
  await expect(position).toHaveValue("2");
  await expect(feedback).toContainText(invalidJson);
  await page.locator("#clear").press("Enter");
  await expect(baselineInput).toHaveAccessibleDescription("");
  await expect(baseline).toBeHidden();
  await expect(summary).toBeHidden();
  await expect(errors).toHaveCount(0);

  await file.setInputFiles(rejected);
  await expect(summary).toHaveText(french ?
    "Échec de l’import de la session · erreurs affichées : 2 / 2" : "Failed session import · errors shown: 2 / 2");
  await summary.press("Space");
  await expect(errors.first()).toBeVisible();
  await summary.press("Escape");
  await expect(file).toBeFocused();
  await expect(file).toHaveAccessibleDescription(french ?
    /session précédente reste affichée\. Anthropic Messages Appels d’outils 3$/ :
    /Previous session still displayed\. Anthropic Messages Tool calls 3$/);
  await expect(errors.first()).toBeHidden();
  await expect(position).toHaveValue("2");
  await expect(feedback).toContainText(invalidJson);

  // Keep a valid call after the 21 errors so the viewer can recover the file.
  const overflow = "{\n".repeat(19) + "null\n{\n" + lines[0];
  const overflowFile = {
    name:"overflow.jsonl", mimeType:"application/json", buffer:Buffer.from(overflow)
  };
  await file.setInputFiles(overflowFile);
  await expect(skipped.locator("option")).toHaveCount(20);
  await skipped.press("End");
  await expect(skipped).toHaveValue("20");
  await expect(skipped).toHaveAccessibleDescription(invalidEvent);
  await skipped.press("Home");
  await expect(skipped).toHaveValue("1");
  await expect(skipped).toHaveAccessibleDescription(invalidJson);
  await expect(skipped).toBeFocused();

  const compare = page.locator("#baseline");
  await compare.setInputFiles(overflowFile);
  await expect(baseline.locator("option")).toHaveCount(20);
  await baseline.press("End");
  await expect(baseline).toBeFocused();
  await expect(baseline).toHaveValue("20");
  await expect(baseline).toHaveAccessibleDescription(invalidEvent);
  await expect(skipped).toHaveValue("1");
  await expect(skipped).toHaveAccessibleDescription(invalidJson);
  await page.locator("#clear").press("Enter");
  await expect(compare).toBeFocused();
  await expect(baseline.locator("option")).toHaveCount(0);
  await expect(page.locator("#baseline-reason")).toBeEmpty();
}

async function checkMalformedRecovery(page, sample, language) {
  await page.reload();
  const input = page.locator("#file");
  const status = page.locator("#status");
  const reason = language === "fr" ? "Ligne JSON invalide" : "Invalid JSON line";
  await input.setInputFiles(sample);
  await expect(status).toContainText((language === "fr" ? "première à la ligne 2" : "first at line 2") + ") — " + reason);
  await expect(page.locator("#repeats")).toHaveText("1");
  await page.locator("#diagnostics summary").press("Enter");
  const details = page.locator("#session-input");
  await expect(details).toBeVisible();
  await expect(details).toContainText(reason);

  const french = language === "fr";
  const position = page.locator("#source-line");
  const feedback = page.locator("#line-feedback");
  await position.fill("2");
  await position.press("Enter");
  await expect(feedback).toHaveText((french ? "Ligne invalide ignorée" : "Skipped malformed line") + " — " + reason);
  await expect(position).toBeFocused();
  await position.fill("3");
  await position.press("Enter");
  await expect(feedback).toHaveText(french ? "Aucune boucle ne couvre cette ligne." : "No loop spans that line.");
  await page.locator("#lookup-unit").selectOption("call");
  await position.fill("2");
  await position.press("Enter");
  await expect(feedback).toBeEmpty();
  const selected = page.locator('#list [aria-pressed="true"]');
  await expect(selected).toContainText(french ? "Appels 2–3" : "Calls 2–3");
  await expect(selected).toBeFocused();
  await expect(selected).toBeInViewport();

  await checkSkippedLineSelectors(page, sample, french);

  // Follow the guide: remove the truncated record but keep the blank line.
  const lines = (await readFile(sample, "utf8")).split("\n");
  lines.splice(1, 1);
  await input.setInputFiles({
    name: "repaired.jsonl", mimeType: "application/json", buffer: Buffer.from(lines.join("\n"))
  });
  await expect(page.locator("#repeats")).toHaveText("2");
  await expect(status).toBeEmpty();
  await expect(details).not.toContainText(reason);
}

async function checkMcpRecovery(page, sample, language) {
  const original = (await readFile(sample, "utf8")).split("\n")[1];
  const french = language === "fr";
  const errors = [
    ["server_name", "", french ? "Nom du serveur MCP absent ou invalide" : "Missing or invalid MCP server name"],
    ["name", "", french ? "Nom d’outil absent ou invalide" : "Missing or invalid tool name"],
    ["input", [], french ? "L’entrée de l’outil MCP doit être un objet JSON" : "MCP tool input must be a JSON object"]
  ];
  const lines = errors.map(([field, value]) => {
    const event = JSON.parse(original);
    const tools = event.content.filter(block => block.type === "mcp_tool_use");
    tools[1][field] = value;
    return JSON.stringify(event);
  });
  lines.push(original);
  await page.reload();
  await page.locator("#file").setInputFiles({
    name:"mcp-repair.jsonl", mimeType:"application/json", buffer:Buffer.from(lines.join("\n"))
  });
  await expect(page.locator("#total")).toHaveText("3");
  await expect(page.locator("#repeats")).toHaveText("1");
  await page.locator("#diagnostics summary").press("Enter");
  const skipped = page.getByLabel(french ? "Ligne ignorée de la session" : "Skipped session line");
  await expect(skipped.locator("option")).toHaveText(["1","2","3"]);
  for (const [index, error] of errors.entries()) {
    if (index) await skipped.press("ArrowDown");
    await expect(skipped).toHaveAccessibleDescription(error[2]);
  }
  await expect(skipped).toBeFocused();
}

async function checkGeminiRecovery(page, sample, language) {
  const lines = (await readFile(sample, "utf8")).split("\n");
  const {tool_id, timestamp, ...incomplete} = JSON.parse(lines[4]);
  const status = page.locator("#status");
  const reason = language === "fr"
    ? "L’appel Gemini nécessite un tool_id ou un horodatage valide"
    : "Gemini call requires tool_id or a valid timestamp";

  async function importRead(read) {
    lines[4] = JSON.stringify(read);
    await page.locator("#file").setInputFiles({
      name:basename(sample), mimeType:"application/json", buffer:Buffer.from(lines.join("\n"))
    });
  }

  await page.reload();
  for (const repair of [{tool_id}, {timestamp}]) {
    await importRead(incomplete);
    await expect(status).toContainText(reason);
    await expect(page.locator("#skipped-line")).toHaveValue("5");
    await expect(page.locator("#total")).toHaveText("3");
    await expect(page.locator("#repeats")).toHaveText("0");
    await page.locator("#near").check();
    await expect(page.locator("#repeats")).toHaveText("0");

    await importRead({...incomplete, ...repair});
    await expect(page.locator("#total")).toHaveText("4");
    await expect(status).toBeEmpty();
    await expect(page.locator("#repeats")).toHaveText("2");
    await page.locator("#near").uncheck();
    await expect(page.locator("#repeats")).toHaveText("2");
    await expect(page.locator("#list button")).toHaveAccessibleDescription(language === "fr" ? "Lignes 3–7" : "Lines 3–7");
  }

  const original = {...incomplete, tool_id, timestamp};
  lines.splice(4, 1,
    JSON.stringify({...original, tool_id:["private-id"]}),
    JSON.stringify({...original, parameters:["private-parameters"]}),
    JSON.stringify(original)
  );
  await page.locator("#file").setInputFiles({
    name:basename(sample), mimeType:"application/json", buffer:Buffer.from(lines.join("\n"))
  });
  await expect(status).toContainText("tool_id");
  await page.locator("#diagnostics summary").press("Enter");
  const skipped = page.locator("#skipped-line");
  await expect(skipped).toHaveValue("5");
  await expect(skipped).toHaveAccessibleDescription(language === "fr" ?
    /^Identifiant tool_id de Gemini invalide/ : /^Invalid Gemini tool_id/);
  await skipped.press("ArrowDown");
  await expect(skipped).toHaveValue("6");
  await expect(skipped).toHaveAccessibleDescription(language === "fr" ?
    "Le champ parameters de Gemini doit contenir un objet JSON" : "Gemini parameters must be a JSON object");
  await expect(skipped).toBeFocused();
  await expect(page.locator("body")).not.toContainText(/private-id|private-parameters/);
  await expect(page.locator("#total")).toHaveText("4");
  await expect(page.locator("#repeats")).toHaveText("1");
  await expect(page.locator("#list button")).toHaveAccessibleDescription(language === "fr" ? "Lignes 7–9" : "Lines 7–9");
}

async function checkAnthropicRecovery(page, sample, language) {
  const lines = (await readFile(sample, "utf8")).split("\n");
  const missingName = JSON.parse(lines[3]);
  delete missingName.content[0].name;
  const missingBlock = {role:"assistant",content:[],stop_reason:"tool_use"};
  const file = page.locator("#file");
  const status = page.locator("#status");
  const french = language === "fr";
  for (const event of [missingName, missingBlock]) {
    await page.reload();
    lines[3] = JSON.stringify(event);
    await file.setInputFiles({
      name:basename(sample), mimeType:"application/json", buffer:Buffer.from(lines.join("\n"))
    });
    await expect(status).toContainText(french ? "première à la ligne 4" : "first at line 4");
    if (event === missingBlock) {
      await expect(status).toContainText(french ?
        "Bloc d’outil manquant pour stop_reason tool_use" : "Missing tool block for stop_reason tool_use");
    } else {
      await expect(status).toContainText(french ? "Nom d’outil absent ou invalide" : "Missing or invalid tool name");
    }
    await expect(page.locator("#total")).toHaveText("3");
    await expect(page.locator("#skipped-line")).toHaveValue("4");
    await expect(page.locator("#repeats")).toHaveText("0");
    await page.locator("#near").check();
    await expect(page.locator("#repeats")).toHaveText("0");

    await file.setInputFiles(sample);
    await expect(page.locator("#total")).toHaveText("4");
    await expect(status).toBeEmpty();
    await expect(page.locator("#skipped-line option")).toHaveCount(0);
    await expect(page.locator("#repeats")).toHaveText("2");
    await page.locator("#near").uncheck();
    await expect(page.locator("#repeats")).toHaveText("2");
    await expect(page.locator("#list button")).toHaveAccessibleDescription(french ? "Lignes 2–6" : "Lines 2–6");
  }
}

async function checkChatRecovery(page, sample, language) {
  const lines = (await readFile(sample, "utf8")).split("\n");
  async function importList(toolCalls) {
    lines[1] = JSON.stringify({role:"assistant",tool_calls:toolCalls});
    await page.locator("#file").setInputFiles({
      name:"chat-list.jsonl", mimeType:"application/json", buffer:Buffer.from(lines.join("\n"))
    });
  }
  await page.reload();
  const status = page.locator("#status");
  const repeats = page.locator("#repeats");
  await importList([null]);
  await expect(status).toContainText(language === "fr" ?
    "première à la ligne 2) — Champs d’événement ou d’outil invalides" :
    "first at line 2) — Invalid event or tool fields");
  await expect(page.locator("#total")).toHaveText("2");
  await expect(repeats).toHaveText("0");
  await page.locator("#near").press("Space");
  await expect(repeats).toHaveText("0");

  await importList([]);
  await expect(repeats).toHaveText("1");
  await expect(status).toBeEmpty();
  await expect(page.locator("#total")).toHaveText("2");
  await page.locator("#near").press("Space");
  await expect(repeats).toHaveText("1");
  await expect(page.locator("#list button")).toHaveAccessibleDescription(
    language === "fr" ? "Lignes 1–3" : "Lines 1–3");
}

async function checkShellRecovery(page, sample, language) {
  const lines = (await readFile(sample, "utf8")).split("\n");
  lines.splice(2, 0, lines[1]);
  lines[1] = lines[1].replace('"git status"', '""');
  assert.notEqual(lines[1], lines[2], "The second batch needs a git status command");
  const french = language === "fr";
  await page.reload();
  await page.locator("#file").setInputFiles({
    name:"corrected-shell.jsonl", mimeType:"application/json", buffer:Buffer.from(lines.join("\n"))
  });
  await expect(page.locator("#total")).toHaveText("3");
  await expect(page.locator("#repeats")).toHaveText("0");
  await page.locator("#diagnostics summary").press("Enter");
  await expect(page.locator("#skipped-line")).toHaveValue("2");
  await expect(page.locator("#skipped-line")).toHaveAccessibleDescription(french ?
    "Le lot shell exige une liste de commandes non vides" : "Shell batch requires a list of nonblank commands");
  await expect(page.locator("#session-input")).toContainText(french ?
    "Appels en double ignorés : 0" : "Duplicate calls skipped: 0");
  await page.locator("#near").press("Space");
  await expect(page.locator("#repeats")).toHaveText("1");
  await expect(page.locator("#list button")).toHaveAccessibleDescription(french ? "Lignes 3–4" : "Lines 3–4");

  // Reuse the valid batch after two failed attempts with the same call ID.
  const batch = JSON.parse(lines[0]);
  function withEnvironment(environment) {
    batch.output[0].environment = environment;
    return JSON.stringify(batch);
  }
  const comparison = [withEnvironment("local"), withEnvironment({type:"container_reference"}), lines[0]];
  await page.locator("#baseline").setInputFiles({
    name:"shell-environments.jsonl", mimeType:"application/json", buffer:Buffer.from(comparison.join("\n"))
  });
  const baseline = page.getByLabel(french ? "Ligne ignorée de la référence" : "Skipped baseline line");
  await expect(baseline.locator("option")).toHaveText(["1", "2"]);
  await expect(baseline).toHaveAccessibleDescription(french ?
    "Type d’environnement shell absent ou invalide" : "Missing or invalid shell environment type");
  await baseline.press("ArrowDown");
  await expect(baseline).toHaveAccessibleDescription(french ?
    "Champ container_id du shell absent ou invalide" : "Missing or invalid shell container_id");
  await expect(page.locator("#skipped-line")).toHaveAccessibleDescription(french ?
    "Le lot shell exige une liste de commandes non vides" : "Shell batch requires a list of nonblank commands");
}

async function checkLocalShellRecovery(page, language) {
  const response = command => JSON.stringify({
    object:"response",
    output:[{type:"local_shell_call",call_id:"local",action:{type:"exec",command}}]
  });
  const corrected = response(["printf","%s",""]);
  const lines = [response(["","%s",""]), corrected, corrected];
  await page.reload();
  await page.locator("#file").setInputFiles({
    name:"local-shell.jsonl", mimeType:"application/json", buffer:Buffer.from(lines.join("\n"))
  });
  await expect(page.locator("#total")).toHaveText("1");
  await page.locator("#diagnostics summary").press("Enter");
  await expect(page.locator("#skipped-line")).toHaveValue("1");
  await expect(page.locator("#skipped-line")).toHaveAccessibleDescription(language === "fr" ?
    "Commande exec du shell local invalide" : "Invalid local shell exec command");
  await expect(page.locator("#session-input")).toContainText(language === "fr" ?
    "Premier doublon à la ligne 3 (original à la ligne 2, appel 1)" :
    "First duplicate at line 3 (original at line 2, call 1)");
}

async function checkReplayLookup(page, sample, language, expected) {
  // Fragment navigation preserves the previous import and expanded diagnostics.
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", language);
  await page.locator("#file").setInputFiles(sample);
  await expect(page.locator("#total")).toHaveText(String(expected.calls));
  await page.locator("#diagnostics summary").press("Enter");
  await checkReplayTarget(page, language, expected);
}

async function checkReplayTarget(page, language, expected) {
  const french = language === "fr";
  const {duplicates, replayLine, originalLine = 1, originalCall, range} = expected;
  const diagnostics = page.locator("#session-input");
  await expect(diagnostics).toContainText(french ?
    `Appels en double ignorés : ${duplicates}` : `Duplicate calls skipped: ${duplicates}`);
  const location = french ?
    `Premier doublon à la ligne ${replayLine} (original à la ligne ${originalLine}, appel ${originalCall})` :
    `First duplicate at line ${replayLine} (original at line ${originalLine}, call ${originalCall})`;
  await expect(diagnostics).toContainText(location);
  const name = french ? "Retrouver l’appel initial du premier doublon" :
    "Find the first duplicate’s original call";
  const jump = page.getByRole("button", {name, exact:true});
  await expect(jump).toHaveAccessibleDescription(location);
  await jump.press("Enter");
  const selected = page.locator('#list [aria-pressed="true"]');
  await expect(selected).toContainText(french ? `Appels ${range}` : `Calls ${range}`);
  await expect(selected).toBeFocused();
  await expect(selected).toBeInViewport();
}

async function checkFilteredShellReplay(page, sample, language) {
  const french = language === "fr";
  const rows = (await readFile(sample, "utf8")).trim().split("\n");
  // Replay the longer timeout. Only near matching puts call 3 in a loop.
  await page.reload();
  await page.locator("#file").setInputFiles({
    name:"shell-replay.jsonl", mimeType:"application/json",
    buffer:Buffer.from([...rows, rows[2]].join("\n"))
  });
  await expect(page.locator("#total")).toHaveText("3");
  await page.locator("#diagnostics summary").press("Enter");
  const search = page.locator("#search");
  const feedback = page.locator("#line-feedback");
  await search.fill("absent-command");
  await page.locator("#find-original").press("Enter");
  await expect(page.locator("#source-line")).toHaveValue("3");
  await expect(feedback).toContainText(french ? "Activez « Inclure les appels similaires »" : "Turn on Include near matches");
  await page.locator("#lookup-near").press("Enter");
  await expect(page.locator("#near")).toBeChecked();
  await expect(page.locator("#source-line")).toBeFocused();
  await expect(feedback).toContainText(french ? "Modifiez les filtres" : "Change the filters");
  await expect(search).toHaveValue("absent-command");
  await page.locator("#lookup-clear").press("Enter");
  await expect(search).toHaveValue("");
  await expect(page.locator("#near")).toBeChecked();
  await expect(page.locator('#list [aria-pressed="true"]')).toBeFocused();
  await checkReplayTarget(page, language, {duplicates:1, replayLine:4, originalLine:3, originalCall:3, range:"1–3"});
  await expect(feedback).toBeEmpty();
}

async function checkFilteredChatReplay(page, sample, language) {
  const target = {calls:4, duplicates:4, replayLine:2, originalCall:3, range:"3–4"};
  await checkReplayLookup(page, sample, language, target);
  const search = page.locator("#search");
  const jump = page.locator("#find-original");
  const position = page.locator("#source-line");
  const feedback = page.locator("#line-feedback");
  await search.fill("config.json");
  await expect(page.locator("#list button")).toHaveCount(1);
  await jump.press("Enter");
  await expect(position).toBeFocused();
  await expect(position).toHaveValue("3");
  await expect(feedback).toContainText(language === "fr" ? "Modifiez les filtres" : "Change the filters");
  await position.press("Escape");
  await expect(jump).toBeFocused();
  await expect(position).toHaveValue("");
  await expect(feedback).toBeEmpty();
  await expect(search).toHaveValue("config.json");
  await search.press("Escape");
  await expect(search).toHaveValue("");
  await checkReplayTarget(page, language, target);
  await expect(page.locator("#detail")).toContainText("settings.json");
}

async function checkReplayIdRepair(page, sample, language) {
  const [first, second] = (await readFile(sample, "utf8")).split("\n").slice(0,2)
    .map(line => JSON.parse(line));
  assert.equal(first.item.call_id, "call_0");
  assert.equal(second.item.call_id, "call_1");
  const file = page.locator("#file");
  const position = page.locator("#source-line");
  const jump = page.locator("#find-original");
  const snapshot = output => JSON.stringify({object:"response",output});
  const layouts = [
    last => [JSON.stringify(first),JSON.stringify({...second,item:last})],
    last => [snapshot([first.item,last])],
    last => [snapshot([first.item]),snapshot([last])]
  ];
  for (const layout of layouts) {
    const upload = callId => {
      const rows = layout({...second.item,call_id:callId});
      return file.setInputFiles({
        name:"retry.jsonl", mimeType:"application/json", buffer:Buffer.from(rows.join("\n"))
      });
    };
    await page.reload();
    await upload(first.item.call_id);
    await expect(page.locator("#total")).toHaveText("1");
    await expect(page.locator("#repeats")).toHaveText("0");
    await page.locator("#diagnostics summary").press("Enter");
    await jump.press("Enter");
    await expect(position).toBeFocused();
    await expect(position).toHaveAccessibleDescription(language === "fr" ?
      /aucune boucle.*doublons/ : /outside any loop.*duplicate IDs/);
    await page.locator("#lookup-unit").selectOption("line");
    const replayLine = String(layout(second.item).length);
    await position.fill(replayLine);
    await position.press("Enter");
    const original = page.locator("#lookup-original");
    await expect(original).toHaveAccessibleDescription(language === "fr" ?
      /original à la ligne 1, appel 1/ : /original at line 1, call 1/);
    await original.press("Enter");
    await expect(position).toHaveValue("1");
    await expect(page.locator("#lookup-unit")).toHaveValue("call");
    await expect(original).toBeHidden();
    await expect(position).toBeFocused();

    await upload(second.item.call_id);
    await expect(page.locator("#total")).toHaveText("2");
    await expect(page.locator("#repeats")).toHaveText("1");
    await expect(page.locator("#session-input")).toContainText(language === "fr" ?
      "Appels en double ignorés : 0" : "Duplicate calls skipped: 0");
    await expect(page.locator("#replay-location")).toBeEmpty();
    await expect(jump).toBeHidden();
    await expect(position).toHaveValue("");
    await expect(position).toHaveAccessibleDescription("");
    await page.locator("#lookup-unit").selectOption("call");
    await position.fill("2");
    await position.press("Enter");
    await expect(page.locator('#list [aria-pressed="true"]')).toBeFocused();
  }
}

async function checkSnapshotRecovery(page, sample, language) {
  const completed = (await readFile(sample, "utf8")).trim().split("\n").at(-1);
  const broken = JSON.parse(completed);
  broken.response.output[1] = {type:"",text:"private-marker"};
  const snapshotFile = first => ({
    name:"snapshot-retry.jsonl", mimeType:"application/json",
    buffer:Buffer.from([first,completed,completed].join("\n"))
  });
  const target = {originalCall:1, range:"1–3"};
  await checkReplayLookup(page, snapshotFile(JSON.stringify(broken)), language,
    {...target, calls:3, duplicates:3, replayLine:3, originalLine:2});
  await expect(page.locator("#repeats")).toHaveText("2");
  await expect(page.locator("#status")).toContainText(language === "fr" ?
    "Élément de sortie invalide" : "Invalid response output item");
  await expect(page.locator("body")).not.toContainText("private-marker");
  await page.locator("#file").setInputFiles(snapshotFile(completed));
  await checkReplayTarget(page, language, {...target, duplicates:6, replayLine:2});
  await expect(page.locator("#status")).toBeEmpty();
  await expect(page.locator("#total")).toHaveText("3");
  await expect(page.locator("#repeats")).toHaveText("2");
}

async function checkChatChoiceRecovery(page, sample, language) {
  const [first, replay] = (await readFile(sample, "utf8")).split("\n");
  const french = language === "fr";
  for (const key of ["message", "tool_calls"]) {
    const completion = JSON.parse(first);
    const choice = completion.choices[1];
    const parent = key === "message" ? choice : choice.message;
    assert.ok(Object.hasOwn(parent, key));
    parent.missing = parent[key];
    delete parent[key];
    await page.reload();
    await page.locator("#file").setInputFiles({
      name:"recovered-choices.jsonl", mimeType:"application/json",
      buffer:Buffer.from(JSON.stringify(completion) + "\n" + replay)
    });
    await expect(page.locator("#status")).toContainText(french ? "première à la ligne 1" : "first at line 1");
    const missingMessage = french ? "Message de l’assistant manquant" : "Missing assistant message";
    const missingCall = french ? "Appel d’outil manquant" : "Missing tool call";
    await expect(page.locator("#status")).toContainText(key === "message" ? missingMessage : missingCall);
    await expect(page.locator("#total")).toHaveText("4");
    await page.locator("#diagnostics summary").press("Enter");
    await expect(page.locator("#session-input")).toContainText(french ?
      "Appels en double ignorés : 0" : "Duplicate calls skipped: 0");
    await expect(page.locator("#find-original")).toBeHidden();
    const loops = page.locator("#list button");
    for (const near of [false, true]) {
      await page.locator("#near").setChecked(near);
      await expect(page.locator("#repeats")).toHaveText("2");
      await expect(loops).toHaveCount(2);
      for (const loop of await loops.all()) {
        await expect(loop).toHaveAccessibleDescription(french ? "Ligne 2" : "Line 2");
      }
    }
  }
}

async function checkKeyboardWalkthrough(page, root) {
  await page.setViewportSize({width:320,height:740});
  for (const [guide,home] of [["guide.html","index.html"],["guide-fr.html","fr.html"]]) {
    await page.goto(pathToFileURL(join(root,guide)).href + "#keyboard");
    await page.locator("#keyboard a").press("Enter");
    await expect(page).toHaveURL(pathToFileURL(join(root,home)).href + "#demo");
    const label = home === "fr.html" ? "Aller aux boucles détectées" : "Skip to loop results";
    await checkDemoKeyboard(page, "chromium", label);
    console.log(guide + " verified offline keyboard walkthrough");
  }
}

async function downloadReport(page, format, label, near) {
  const button = page.locator(format === "png" ? "#save" : "#save-" + format);
  await page.evaluate(() => {
    globalThis.reportClick = "no click";
    globalThis.document.addEventListener("click", event => {
      globalThis.reportClick = event.target.id || event.target.tagName;
    }, {capture:true, once:true});
  });
  try {
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      button.click()
    ]);
    // Chromium can drop downloads after ten in a second. Pace consecutive
    // exports from this viewer, including PNGs, without retrying a missed click.
    const bytes = await readFile(await download.path());
    await delay(110);
    return bytes;
  } catch (error) {
    const target = await page.evaluate(() => globalThis.reportClick).catch(() => "page unavailable");
    const mode = near ? "near" : "exact";
    throw new Error(`Failed to download ${label} --${format} (${mode}), click target ${target}`, {cause:error});
  }
}

async function checkSavedReports(page, paths, formats) {
  const label = paths.map(path => basename(path)).join(" vs ");
  for (const near of [false, true]) {
    await page.locator("#near").setChecked(near);
    for (const format of formats) {
      const args = ["cli.js", "--" + format, ...(near ? ["--near"] : []), ...paths];
      const expected = execFileSync(process.execPath, args);
      const actual = await downloadReport(page, format, label, near);
      assert.deepEqual(actual, expected, label + (near ? " near " : " exact ") + format);
    }
  }
  console.log(label + " exact and near reports match CLI");
}

async function checkReports(page, sample, baseline) {
  await page.locator("#file").setInputFiles(sample);
  await expect(page.locator("#reset")).toBeVisible();
  if (baseline) {
    await page.locator("#baseline").setInputFiles(baseline);
    await expect(page.locator("#comparison")).not.toBeEmpty();
  }
  await checkSavedReports(page, baseline ? [sample, baseline] : [sample], ["loops"]);
  await page.locator("#reset").click();
}

async function checkZoomedComparison(page, examples, language) {
  const sample = join(examples, "chat-replay.jsonl");
  const baseline = join(examples, "codex.jsonl");
  await page.reload();
  await page.locator("#file").setInputFiles(sample);
  const results = page.locator("#list button");
  await expect(results).toHaveCount(2);
  await page.locator("#baseline").setInputFiles(baseline);
  await expect(page.locator("#comparison")).toContainText("Codex");
  await page.locator("#search").fill("settings.json");
  await expect(results).toHaveCount(1);
  await page.locator("#zoom").press("Space");
  const range = page.locator("#range");
  await expect(range).toContainText("3–4");
  const scope = language === "fr" ? "zoom ou les filtres" : "zoom or filters";
  await expect(page.locator("#export-scope")).toContainText(scope);
  await checkSavedReports(page, [sample, baseline], ["json","loops"]);
  await expect(results).toHaveCount(1);
  await expect(range).toContainText("3–4");
  await expect(page.locator("#zoom")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#export-scope")).toContainText(scope);
}

async function checkFilteredDownloads(page, examples, language) {
  const sample = join(examples, "multi-step.jsonl");
  const baseline = join(examples, "codex.jsonl");
  await page.reload();
  await page.locator("#file").setInputFiles(sample);
  const results = page.locator("#list button");
  await expect(page.locator("#reset")).toBeVisible();
  await expect(results.first()).toBeVisible();
  await page.locator("#baseline").setInputFiles(baseline);
  await expect(page.locator("#comparison")).toContainText("Codex");

  async function summaryImage() {
    return downloadReport(page, "png", basename(sample), await page.locator("#near").isChecked());
  }

  const original = await summaryImage();
  const scope = page.locator("#export-scope");
  const zoom = page.locator("#zoom");
  await zoom.press("Space");
  await expect(zoom).toHaveAttribute("aria-pressed", "true");
  await expect(scope).toBeVisible();
  await expect(scope).toContainText(language === "fr" ? "zone agrandie" : "zoomed timeline");
  assert.deepEqual(await summaryImage(), original, "Zoom changed the session PNG");
  await page.locator("#search").fill("no such command");
  await expect(results).toHaveCount(0);
  await expect(zoom).toHaveAttribute("aria-pressed", "false");
  await expect(scope).toBeVisible();
  await expect(scope).toContainText(language === "fr" ? "masqués par les filtres" : "hidden by filters");
  assert.deepEqual(await summaryImage(), original, "Filtering changed the session PNG");
  await checkSavedReports(page, [sample, baseline], ["json","loops"]);
  await expect(results).toHaveCount(0);
  await page.locator("#clear-filters").click();
  await expect(scope).toBeHidden();
  await expect(results.first()).toBeVisible();
}

async function checkCancelledReplacement(page, selector, replacement, french) {
  const chooser = page.locator(selector);
  // Pause just this file after one byte so Escape cannot race a fast local read.
  await chooser.evaluate(input => {
    input.addEventListener("change", () => {
      const file = input.files[0];
      file.stream = () => {
        input.pendingRead = new globalThis.ReadableStream({
          async start(controller) {
            controller.enqueue(new Uint8Array(await file.slice(0,1).arrayBuffer()));
          }
        });
        return input.pendingRead;
      };
    }, {capture:true, once:true});
  });
  await chooser.setInputFiles(replacement);
  await expect(page.locator("#import-progress")).toHaveJSProperty("value",1);
  await expect(chooser).toHaveAttribute("aria-keyshortcuts","Escape");
  await chooser.press("Escape");
  await expect(chooser).toBeFocused();
  await expect(chooser).not.toHaveAttribute("aria-keyshortcuts","Escape");
  await expect.poll(() => chooser.evaluate(input => input.pendingRead.locked)).toBe(false);
  const sessionNotice = french ? "Importation annulée." : "Import cancelled.";
  const baselineNotice = french ? "Importation de la référence annulée." : "Baseline import cancelled.";
  await expect(page.locator("#status")).toHaveText(selector === "#file" ? sessionNotice : baselineNotice);
}

async function checkGuideJsonl(page, guideUrl, language) {
  await page.goto(guideUrl + "#formats");
  const example = await page.locator("#formats + p + pre code").innerText();
  const rows = example.trim().split("\n");
  assert.equal(rows.length,2);
  const array = JSON.stringify(rows.map(row => JSON.parse(row)));
  const quoted = rows.map(row => JSON.stringify(row)).join("\n");
  await page.locator("header a.button").click();
  const input = page.locator("#file");
  const load = text => input.setInputFiles({name:"demo.jsonl",mimeType:"application/json",buffer:Buffer.from(text)});
  const french = language === "fr";
  for (const [text,reason] of [
    [array, french ? "Tableau JSON détecté" : "JSON array detected"],
    [quoted, french ? "Chaîne JSON détectée" : "JSON string detected"]
  ]) {
    await load(text);
    await expect(page.locator("#status")).toContainText(reason);
    await expect(page.locator("#total")).toHaveText("80");
  }
  const summary = page.locator("#failed-summary");
  await summary.press("Enter");
  await expect(page.locator("#failed-lines li")).toHaveCount(2);
  await summary.press("Escape");
  await expect(input).toBeFocused();
  await load(example);
  await expect(page.locator("#total")).toHaveText("2");
  await expect(page.locator("#repeats")).toHaveText("1");
  await expect(page.locator("#detail")).toContainText("demo.txt");
  await expect(page.locator("#status")).toBeEmpty();
}

async function checkEncodingRecovery(page, examples, language) {
  const french = language === "fr";
  const session = page.locator("#file");
  const baseline = page.locator("#baseline");
  const link = page.locator("#encoding-link");
  const help = page.locator("#encoding-help");
  await page.reload();
  await session.setInputFiles(join(examples,"claude-code.jsonl"));
  await expect(page.locator("#total")).toHaveText("5");
  await baseline.setInputFiles(join(examples,"codex.jsonl"));
  await expect(page.locator("#comparison")).toContainText("Codex");

  const row = JSON.stringify({role:"assistant",content:[{type:"tool_use",name:"Read",input:{path:"雪.txt"}}]});
  const complete = Buffer.from(row + "\n" + row);
  const truncated = complete.subarray(0,complete.lastIndexOf("雪") + 2);
  const corrupt = Buffer.concat([truncated,Buffer.from("\nprivate-marker")]);
  const archive = Buffer.concat([Buffer.from([80,75,3,4]), Buffer.from("private-marker")]);
  await baseline.setInputFiles({name:"samples.zip",mimeType:"application/zip",buffer:archive});
  await expect(page.locator("#status")).toContainText(french ? "Archive ZIP détectée" : "ZIP archive detected");
  await expect(page.locator("body")).not.toContainText("private-marker");
  await expect(link).toBeHidden();
  await expect(page.locator("#comparison")).toContainText("Codex");
  const marked = "\ufeffprivate-marker";
  const utf16 = Buffer.from(marked,"utf16le");
  const utf32 = Buffer.alloc(marked.length * 4);
  for (let i = 0; i < marked.length; i++) utf32.writeUInt32LE(marked.charCodeAt(i),i * 4);
  const failures = [
    [truncated, french ? "dernier caractère est incomplet" : "ends mid-character"],
    [corrupt, french ? "Choisissez un fichier JSONL" : "Choose a UTF-8 JSONL file"],
    [utf16, french ? "UTF-16 détectée" : "UTF-16 byte order mark detected"],
    [utf32, french ? "UTF-32 détectée" : "UTF-32 byte order mark detected"],
    [Buffer.from(utf16).swap16(), french ? "UTF-16 détectée" : "UTF-16 byte order mark detected"],
    [Buffer.from(utf32).swap32(), french ? "UTF-32 détectée" : "UTF-32 byte order mark detected"]
  ];
  for (const chooser of [session, baseline]) {
    for (const [buffer,expected] of failures) {
      await chooser.setInputFiles({name:"replacement.jsonl",mimeType:"application/json",buffer});
      await expect(page.locator("#status")).toContainText(expected);
      await expect(page.locator("body")).not.toContainText("private-marker");
      await link.press("Enter");
      await expect(help).toBeFocused();
      await expect(help).toContainText(french ? "copie en UTF-8" : "copy as UTF-8");
      await help.press("Escape");
      await expect(chooser).toBeFocused();
      await expect(page.locator("#total")).toHaveText("5");
      await expect(page.locator("#comparison")).toContainText("Codex");
    }
  }
  await session.setInputFiles({name:"replacement.jsonl",mimeType:"application/json",buffer:complete});
  await expect(page.locator("#detail")).toContainText("雪.txt");
  await expect(page.locator("#repeats")).toHaveText("1");
  await expect(link).toBeHidden();
  await expect(page.locator("#status")).toBeEmpty();
}

async function checkBaselineRetry(page, examples) {
  const french = await page.locator("html").getAttribute("lang") === "fr";
  async function checkExportDescription(source, count) {
    const exact = french ? "Correspondances exactes uniquement" : "Exact matches only";
    const near = french ? "Correspondances approximatives incluses" : "Includes near matches";
    const mode = await page.locator("#near").isChecked() ? near : exact;
    await expect(page.locator("#save")).toHaveAccessibleDescription(mode);
    let description = mode;
    if (source) {
      description += french ? " Référence · " + source + " · Appels d’outils: " + count :
        " Baseline · " + source + " · Tool calls: " + count;
    }
    for (const id of ["#save-json", "#save-loops"]) {
      await expect(page.locator(id)).toHaveAccessibleDescription(description);
    }
  }
  const sample = join(examples, "near-match.jsonl");
  const original = join(examples, "codex.jsonl");
  const replacement = join(examples, "claude-code.jsonl");
  const baseline = page.locator("#baseline");
  const comparison = page.locator("#comparison");
  await page.reload();
  await page.locator("#file").setInputFiles(sample);
  await expect(page.locator("#reset")).toBeVisible();
  await baseline.setInputFiles(original);
  await expect(comparison).toContainText("Codex");
  for (const selector of ["#file","#baseline"]) {
    await checkCancelledReplacement(page, selector, replacement, french);
    await checkSavedReports(page, [sample, original], ["json", "loops"]);
  }
  console.log(french ? "fr" : "en", "verified saved comparisons after both Escape cancellations");
  await baseline.setInputFiles({
    name:"rejected.jsonl", mimeType:"application/json", buffer:Buffer.from("{\nnull")
  });
  await expect(page.locator("#failed-summary")).toBeVisible();
  await checkExportDescription("Codex", 3);
  await checkSavedReports(page, [sample, original], ["json", "loops"]);
  await baseline.setInputFiles(replacement);
  await expect(comparison).toContainText("Claude Code");
  await expect(page.locator("#failed-summary")).toBeHidden();
  await checkExportDescription("Claude Code", 5);
  await checkSavedReports(page, [sample, replacement], ["json", "loops"]);
  const responses = join(examples, "openai-responses.jsonl");
  const rows = (await readFile(responses,"utf8")).trim().split(/\r?\n/);
  const stream = rows.map(row => "event: private-marker\r\ndata: " + row + "\r\n\r\n").join("");
  await baseline.setInputFiles({
    name:"stream.jsonl", mimeType:"text/event-stream", buffer:Buffer.from(stream)
  });
  await expect(baseline).toHaveAccessibleDescription(/SSE.*Claude Code/);
  await expect(page.locator("body")).not.toContainText("private-marker");
  await page.locator("#failed-summary").press("Escape");
  await expect(baseline).toBeFocused();
  await checkExportDescription("Claude Code", 5);
  await baseline.setInputFiles(responses);
  await expect(page.locator("#baseline-input")).toContainText(french ?
    "Premier doublon à la ligne 4 (original à la ligne 1, appel 1)" :
    "First duplicate at line 4 (original at line 1, call 1)");
  await expect(page.locator("#find-original")).toBeHidden();
  await expect(page.locator("#failed-summary")).toBeHidden();
  await checkSavedReports(page, [sample, responses], ["json", "loops"]);
  await page.locator("#clear").click();
  await checkExportDescription();
  await page.locator("#reset").click();
}

async function main() {
  if (process.argv.length !== 3) {
    throw new Error("Usage: node verify-package.js <extracted website directory>");
  }
  const root = resolve(process.argv[2]);
  const packagedViewer = join(root, "looplens.html");
  execFileSync(process.execPath, ["build.mjs", "--check", "looplens.html", packagedViewer]);
  const viewer = pathToFileURL(packagedViewer).href;
  const names = (await readdir(join(root, "examples"))).filter(name => name.endsWith(".jsonl")).sort();
  const sourceNames = (await readdir("examples")).filter(name => name.endsWith(".jsonl")).sort();
  assert.ok(sourceNames.length, "Source examples are missing");
  assert.deepEqual(names, sourceNames, "Packaged examples differ from the source checkout");
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    const requests = [];
    await context.route(/^https?:/, route => {
      requests.push(route.request().url());
      return route.abort();
    });
    await checkFragments(page, root, viewer);
    await checkLanguageLinks(page, root);
    for (const [home, language] of [["index.html", "en"], ["fr.html", "fr"]]) {
      await page.goto(pathToFileURL(join(root, home)).href);
      const card = language === "fr" ? "social-fr.png" : "social.png";
      const preview = await page.locator('meta[property="og:image"]').getAttribute("content");
      assert.ok(new URL(preview).pathname.endsWith("/" + card), home + " preview URL");
      const packagedCard = await readFile(join(root, "images", card));
      const sourceCard = await readFile(join("docs", card));
      assert.ok(packagedCard.equals(sourceCard), home + " has a mismatched preview image");
      const screenshots = page.locator("#screenshots img");
      const expectedImages = new Set(["overview.png","mobile.png"].map(name =>
        pathToFileURL(join(root, "images", name)).href
      ));
      await expect(screenshots).toHaveCount(2);
      for (const image of await screenshots.all()) {
        await image.scrollIntoViewIfNeeded();
        const dimensions = await image.evaluate(async img => {
          await img.decode();
          return {
            src: img.src,
            href: img.closest("a")?.href,
            actual: [img.naturalWidth, img.naturalHeight],
            declared: [Number(img.getAttribute("width")), Number(img.getAttribute("height"))]
          };
        });
        assert.ok(expectedImages.delete(dimensions.src), home + " unexpected screenshot " + dimensions.src);
        assert.equal(dimensions.href, dimensions.src, home + " full-size screenshot link");
        assert.deepEqual(dimensions.actual, dimensions.declared, dimensions.src);
      }
      await page.locator("iframe").scrollIntoViewIfNeeded();
      const demo = page.frameLocator("iframe");
      await expect(demo.locator("html")).toHaveAttribute("lang", language);
      await expect(demo.locator("#total")).toHaveText("80");
      const sample = join(root, "examples", "copilot-sdk.jsonl");
      await demo.locator("#file").setInputFiles(sample);
      await expect(demo.locator("#total")).toHaveText("4");
      await expect(demo.locator("#repeats")).toHaveText("2");
      const pendingReport = page.waitForEvent("download");
      await demo.locator("#save-loops").click();
      const report = await pendingReport;
      assert.equal(report.suggestedFilename(), "looplens-loops.json");
      const expectedReport = execFileSync(process.execPath, ["cli.js", "--loops", sample]);
      assert.deepEqual(await readFile(await report.path()), expectedReport, home + " embedded export");
      const guide = language === "fr" ? "guide-fr.html" : "guide.html";
      const destination = language === "fr" ? viewer + "#fr" : viewer;
      for (const [file, selector] of [[home, ".demo-bar a"], [home, "header a.button"], [guide, "header a.button"]]) {
        await page.goto(pathToFileURL(join(root, file)).href);
        const link = page.locator(selector);
        assert.equal(await link.evaluate(node => node.href), destination, file + " " + selector);
        await link.click();
        await expect(page).toHaveURL(destination);
        await expect(page.locator("html")).toHaveAttribute("lang", language);
        await expect(page.locator("#total")).toHaveText("80");
      }
      await checkGuideJsonl(page, pathToFileURL(join(root,guide)).href, language);
      console.log(guide + " verified array and quoted event recovery using the displayed JSONL example");
      console.log(home + " verified embedded import, report download and localized demo links offline");
    }
    for (const guide of ["guide.html", "guide-fr.html"]) {
      // Isolate clicks so Chromium's rapid-download limit cannot hide a broken link.
      for (const name of names) {
        const tab = await context.newPage();
        const fragment = "#" + basename(name, ".jsonl");
        await tab.goto(pathToFileURL(join(root, guide)).href + fragment);
        await expect(tab.locator("a[download]")).toHaveCount(names.length);
        await expect(tab.locator(fragment)).toBeFocused();
        const translated = guide === "guide.html" ? "guide-fr.html" : "guide.html";
        await expect(tab.locator("header .language")).toHaveAttribute("href", translated + fragment);
        await expect(tab.locator(`a[download="${name}"]`)).toBeFocused();
        const pending = tab.waitForEvent("download");
        await tab.keyboard.press("Enter");
        const download = await pending;
        assert.equal(download.suggestedFilename(), name, guide);
        const saved = await readFile(await download.path());
        assert.deepEqual(saved, await readFile(join("examples", name)), guide + " " + name);
        await tab.keyboard.press("Escape");
        const entry = tab.locator(`.sample-index a[href="${fragment}"]`);
        await expect(entry).toBeFocused();
        await expect(entry).toBeInViewport();
        const filter = tab.getByRole("searchbox");
        await tab.keyboard.press("Escape");
        await expect(filter).toBeFocused();
        await tab.keyboard.insertText(name);
        await expect(tab.locator(".sample-index a:visible")).toHaveCount(1);
        await filter.press("Tab");
        await expect(entry).toBeFocused();
        // Both paths must work even when the URL already has the sample fragment.
        for (const start of [entry, filter]) {
          await start.press("Enter");
          await expect(tab.locator(fragment)).toBeFocused();
          await expect(tab.locator(fragment)).toBeInViewport();
          await tab.keyboard.press("Escape");
          await expect(entry).toBeFocused();
          await tab.keyboard.press("Escape");
          await expect(filter).toBeFocused();
          await expect(filter).toBeInViewport();
          await expect(filter).toHaveValue(name);
          await expect(filter).toHaveJSProperty("selectionStart", 0);
          await expect(filter).toHaveJSProperty("selectionEnd", name.length);
        }
        // A pasted CLI path must find the right download even from a different fragment.
        const nextName = names[(names.indexOf(name) + 1) % names.length];
        const toggle = tab.locator("header .language");
        const nextFragment = "#" + basename(nextName, ".jsonl");
        const paths = [
          "examples/" + nextName, "./examples/" + nextName, ".\\examples\\" + nextName,
          "/Users/test/My Downloads/" + nextName, '"C:\\My Downloads\\' + nextName + '"'
        ];
        for (const path of paths) {
          await filter.fill(path);
          await expect(tab.locator(".sample-index a:visible")).toHaveAttribute("href", nextFragment);
          await expect(toggle).toHaveAttribute("href", translated + nextFragment);
          await expect(tab).toHaveURL(pathToFileURL(join(root, guide)).href + fragment);
        }
        await toggle.press("Enter");
        await expect(tab.locator(`a[download="${nextName}"]`)).toBeFocused();
        await tab.keyboard.press("Escape");
        await expect(filter).toHaveValue("");
        await tab.close();
      }
      console.log(guide + " verified " + names.length + " offline downloads, keyboard returns and translated path searches");
    }
    await page.goto(viewer);
    for (const name of names) {
      const sample = join(root, "examples", name);
      const original = await readFile(join("examples", name));
      assert.deepEqual(await readFile(sample), original);
      await checkReports(page, sample);
    }
    await checkReports(page, join(root, "examples", "near-match.jsonl"),
      join(root, "examples", "mixed-timing.jsonl"));
    await checkKeyboardWalkthrough(page, root);
    await page.setViewportSize({width:320,height:740});
    await page.goto(viewer);
    await checkMcpReplay(page, join(root, "examples", "openai-mcp.jsonl"));
    console.log("Offline MCP replay lookup preserves the import across language changes");
    for (const language of ["en", "fr"]) {
      await page.goto(viewer + "#" + language);
      await checkFilteredDownloads(page, join(root, "examples"), language);
      await checkZoomedComparison(page, join(root, "examples"), language);
      console.log(language + " verified full-session JSON and PNG downloads with all results hidden");
      await checkBaselineRetry(page, join(root, "examples"));
      console.log(language + " verified saved comparisons after failed and successful replacements");
      await checkEncodingRecovery(page, join(root, "examples"), language);
      console.log(language + " verified offline UTF-8 repair, keyboard return and Unicode retry");
      await checkMalformedRecovery(page, join(root, "examples", "malformed-recovery.jsonl"), language);
      console.log(language + " verified offline recovery, session and baseline selectors, lookup and repair");
      await checkMcpRecovery(page, join(root, "examples", "anthropic-mcp.jsonl"), language);
      console.log(language + " verified offline MCP field errors and recovery");
      await checkGeminiRecovery(page, join(root, "examples", "gemini-cli.jsonl"), language);
      console.log(language + " verified Gemini ID and timestamp repairs in both matching modes");
      await checkAnthropicRecovery(page, join(root, "examples", "anthropic-messages.jsonl"), language);
      console.log(language + " verified offline Anthropic name and tool block repairs");
      await checkChatRecovery(page, join(root, "examples", "openai-chat.jsonl"), language);
      console.log(language + " verified offline Chat list recovery in both matching modes");
      await checkShellRecovery(page, join(root, "examples", "openai-shell.jsonl"), language);
      console.log(language + " verified corrected shell batch IDs and near match location");
      await checkFilteredShellReplay(page, join(root, "examples", "openai-shell.jsonl"), language);
      console.log(language + " verified shell replay guidance through matching mode and search changes");
      await checkLocalShellRecovery(page, language);
      console.log(language + " verified local shell recovery and replay location");
      await checkReplayLookup(page, join(root, "examples", "openai-responses.jsonl"), language, {
        calls:3, duplicates:3, replayLine:4, originalCall:1, range:"1–3"
      });
      console.log(language + " verified offline Responses replay lookup by keyboard");
      await checkReplayIdRepair(page, join(root, "examples", "openai-responses.jsonl"), language);
      console.log(language + " verified replay ID repair on shared and separate lines");
      await checkSnapshotRecovery(page, join(root, "examples", "openai-responses.jsonl"), language);
      console.log(language + " verified replay lookup after a corrected Responses snapshot");
      await checkFilteredChatReplay(page, join(root, "examples", "chat-replay.jsonl"), language);
      console.log(language + " verified offline Chat replay lookup on a shared line");
      await checkChatChoiceRecovery(page, join(root, "examples", "chat-replay.jsonl"), language);
      console.log(language + " verified both recovered Chat loops on line 2");
      await checkCopilotAliases(page, join(root, "examples", "copilot-mcp.jsonl"));
      console.log(language + " verified offline Copilot aliases in exact and near modes");
    }
    assert.deepEqual(requests, []);
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

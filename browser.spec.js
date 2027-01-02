const {checkMcpReplay, checkCopilotAliases} = require("./mcp-replay");
const { test, expect } = require("@playwright/test");
const { pathToFileURL } = require("node:url");
const { readFile, copyFile } = require("node:fs/promises");

async function open(page, file = "index.html") {
  const network = [];
  page.on("request", request => {
    if (!request.url().startsWith("file:")) network.push(request.url());
  });
  // WebKit offline emulation also rejects file: navigations. Block HTTP explicitly there.
  if (page.context().browser().browserType().name() === "webkit") {
    await page.route(/^https?:/i, route => route.abort());
  } else {
    await page.context().setOffline(true);
  }
  await page.goto(pathToFileURL(file).href);
  await expect(page.locator("#total")).toHaveText("80");
  return network;
}

async function upload(page, text, selector = "#file") {
  await page.locator(selector).setInputFiles({
    name: "synthetic.jsonl", mimeType: "application/json", buffer: Buffer.from(text)
  });
}

async function exportImage(page) {
  const ready = page.waitForEvent("download");
  await page.locator("#save").click();
  const download = await ready;
  expect(download.suggestedFilename()).toBe("looplens.png");
  return readFile(await download.path());
}

test("portable build downloads a real PNG offline without embedding arguments", async ({page}, testInfo) => {
  // A downloaded release has no neighboring source scripts to fall back on.
  const portable = testInfo.outputPath("LoopLens hors ligne # démo.html");
  await copyFile("looplens.html",portable);
  const requests = await open(page, portable);
  await expect(page.locator("script[src], link[rel=stylesheet]")).toHaveCount(0);
  const row = path => JSON.stringify({type:"assistant",message:{content:[
    {type:"tool_use",name:"Read",input:{file_path:path}}
  ]}});
  const load = async path => {
    await upload(page, [row(path),row(path)].join("\n"));
    await expect(page.locator("#detail")).toContainText(path);
    return exportImage(page);
  };
  const first = await load("private-α.ts");
  const second = await load("<img src=example>");
  expect(first.equals(second)).toBe(true);
  // Identical counts, different matching policy.
  await page.locator("#near").check();
  await expect(page.locator("#repeats")).toHaveText("1");
  expect((await exportImage(page)).equals(first)).toBe(false);
  const pixels = await page.evaluate(async data => {
    const image = new Image();
    image.src = "data:image/png;base64," + data;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image,0,0);
    const legend = Array.from({length:5}, (_,i) =>
      Array.from(ctx.getImageData(69 + i * 216,579,1,1).data));
    return [image.width,image.height,...ctx.getImageData(100,430,1,1).data,legend];
  },first.toString("base64"));
  expect(pixels).toEqual([1200,630,146,186,250,255,[
    [146,186,250,255], [194,163,255,255], [255,153,106,255],
    [103,223,195,255], [175,180,187,255]
  ]]);
  expect(requests).toEqual([]);
});

test("the file chooser offers an accessible link to supported log formats in both languages", async ({page}) => {
  await page.setViewportSize({width:320,height:740});
  await open(page);
  await page.getByRole("link",{name:"Supported formats"}).press("Enter");
  await expect(page.locator("#session-help summary")).toBeFocused();
  await expect(page.locator("#session-help")).toHaveAttribute("open","");
  await expect(page.locator("#session-help")).toContainText("OpenAI Responses");
  await expect(page.locator("#session-help")).toContainText("OpenAI Realtime");
  await expect(page.locator("#session-help")).toContainText("conversation.created");
  await expect(page.locator("#session-help")).toContainText("response.done");
  await expect(page.locator("#session-help")).toContainText("select Explain line");
  await expect(page.locator("#session-help")).toContainText("Each list shows the first 20 errors");
  await expect(page.locator("#session-help")).toContainText("Each completed shell_call");
  await expect(page.locator("#session-help")).toContainText("every command must contain more than whitespace");
  await expect(page.locator("#session-help")).toContainText('Later arguments can be empty, as in ["printf", "%s", ""]');
  await expect(page.locator("#session-help")).toContainText('{"type":"local"}. A bare string like "local"');
  await expect(page.locator("#session-help")).toContainText("container_reference, keep container_id as a nonblank string");
  await expect(page.locator("#session-help")).toContainText("keep the response id as a nonblank string");
  await expect(page.locator("#session-help")).toContainText("keep that choice in the same position");
  await expect(page.locator("#session-help")).toContainText("skip the entire completion, including other choices");
  await expect(page.locator("#session-help")).toContainText("An empty list [] adds no calls. The list [null] makes LoopLens skip the whole line");
  await expect(page.locator("#session-help")).toContainText("If tool_id is missing or null, keep a valid timestamp");
  await expect(page.locator("#session-help")).toContainText('use "parameters":{}. An array like [] or a string like "{}" makes LoopLens skip the line');
  await expect(page.locator("#session-help")).toContainText("keep server_label on OpenAI mcp_call");
  await expect(page.locator("#session-help")).toContainText("toolName from any pass (workspace_view)");
  await expect(page.locator("#session-help")).toContainText("when stop_reason is tool_use, keep the tool block");
  await expect(page.locator("#session-help")).toContainText("Each tool block needs a nonblank name");
  await expect(page.locator("#session-help")).toContainText("server_name on Anthropic mcp_tool_use");
  await expect(page.locator("#session-help")).toContainText("call_id");
  expect(await page.locator("html").evaluate(root => root.scrollWidth)).toBe(320);
  await page.goto(pathToFileURL("index.html").href + "#fr");
  await page.reload();
  await page.getByRole("link",{name:"Formats acceptés"}).press("Enter");
  await expect(page.locator("#session-help summary")).toBeFocused();
  await expect(page).toHaveURL(/#fr$/);
  await expect(page.locator("#session-help")).toHaveAttribute("open","");
  await expect(page.locator("#session-help")).toContainText("OpenAI Responses");
  await expect(page.locator("#session-help")).toContainText("OpenAI Realtime");
  await expect(page.locator("#session-help")).toContainText("conversation.created");
  await expect(page.locator("#session-help")).toContainText("response.done");
  await expect(page.locator("#session-help")).toContainText("activez Expliquer la ligne");
  await expect(page.locator("#session-help")).toContainText("Chaque liste affiche les 20 premières erreurs");
  await expect(page.locator("#session-help")).toContainText("Chaque shell_call terminé");
  await expect(page.locator("#session-help")).toContainText("chaque commande doit contenir au moins un caractère non blanc");
  await expect(page.locator("#session-help")).toContainText('Les arguments suivants peuvent être vides, comme dans ["printf", "%s", ""]');
  await expect(page.locator("#session-help")).toContainText('{"type":"local"}. Avec une simple chaîne comme "local"');
  await expect(page.locator("#session-help")).toContainText("container_reference, conservez un identifiant container_id");
  await expect(page.locator("#session-help")).toContainText("gardez un index distinct par choix");
  await expect(page.locator("#session-help")).toContainText("gardez ce choix à la même position");
  await expect(page.locator("#session-help")).toContainText("ignore toute la réponse, y compris les autres choix");
  await expect(page.locator("#session-help")).toContainText("La liste vide [] n’ajoute aucun appel. Avec [null], LoopLens ignore toute la ligne");
  await expect(page.locator("#session-help")).toContainText("Si tool_id est absent ou vaut null, gardez un horodatage valide");
  await expect(page.locator("#session-help")).toContainText('utilisez "parameters":{}. Un tableau comme [] ou une chaîne comme "{}" oblige LoopLens à ignorer la ligne');
  await expect(page.locator("#session-help")).toContainText("conservez server_label dans les éléments mcp_call");
  await expect(page.locator("#session-help")).toContainText("toolName de n’importe quel passage (workspace_view)");
  await expect(page.locator("#session-help")).toContainText("si stop_reason vaut tool_use, conservez le bloc d’outil");
  await expect(page.locator("#session-help")).toContainText("Chaque bloc d’outil doit avoir un champ name non vide");
  await expect(page.locator("#session-help")).toContainText("server_name dans les blocs mcp_tool_use");
  await expect(page.locator("#session-help")).toContainText("call_id");
  expect(await page.locator("html").evaluate(root => root.scrollWidth)).toBe(320);
});

test("the standalone demo begins in English with all external requests blocked", async ({page}, testInfo) => {
  const portable = testInfo.outputPath("LoopLens offline.html");
  await copyFile("looplens.html",portable);
  const requests = await open(page,portable);
  await expect(page.locator("html")).toHaveAttribute("lang","en");
  await expect(page.locator("#language")).toHaveText("Français");
  await expect(page.locator("#total")).toHaveText("80");
  await expect(page.locator("#count")).toHaveText("3");
  await expect(page.locator("#list button")).toHaveCount(3);
  expect(requests).toEqual([]);
});

test("selected loops report physical JSONL lines across blanks and tool results", async ({page}) => {
  await open(page);
  const tool = {type:"tool_use",name:"read",input:{path:"demo"}};
  const row = JSON.stringify({role:"assistant",content:[tool]});
  await upload(page,["{","",row,'{"role":"tool","content":"done"}',row].join("\r\n"));
  await expect(page.locator("#note")).toContainText("Lines 3–5");
  await expect(page.locator("#list button")).toHaveAccessibleDescription("Lines 3–5");
  await page.locator("#language").click();
  await expect(page.locator("#note")).toContainText("Lignes 3–5");
  await expect(page.locator("#list button")).toHaveAccessibleDescription("Lignes 3–5");
  await upload(page,JSON.stringify({role:"assistant",content:[tool,tool]}));
  await expect(page.locator("#note")).toContainText("Ligne 1");
  await expect(page.locator("#list button")).toHaveAccessibleDescription("Ligne 1");
});

test("bad imports preserve the demo and Codex recovery works", async ({page}) => {
  await open(page);
  await upload(page,"{");
  await expect(page.locator("#status")).toContainText("No supported");
  await expect(page.locator("#total")).toHaveText("80");
  const call = JSON.stringify({type:"response_item",payload:{
    type:"function_call",name:"exec_command",arguments:'{"cmd":"ls"}'
  }});
  await upload(page,["{",call,call].join("\n"));
  await expect(page.locator("#name")).toHaveText("Codex");
  await expect(page.locator("#status")).toContainText("1");
  await expect(page.locator("#repeats")).toHaveText("1");
});

test("broken response snapshots interrupt repeats and explain the required array", async ({page}) => {
  await open(page);
  const rows = (await readFile("examples/openai-responses.jsonl","utf8")).split("\n");
  const load = output => upload(page,[rows[0],JSON.stringify({type:"response.done",response:{output}}),rows[2]].join("\n"));
  await load("private-marker");
  await expect(page.locator("#status")).toContainText("expected an output array");
  await expect(page.locator("#repeats")).toHaveText("0");
  await page.locator("#language").click();
  await expect(page.locator("#status")).toContainText("tableau output attendu");
  await expect(page.locator("body")).not.toContainText("private-marker");
  await load([JSON.parse(rows[1]).item]);
  await expect(page.locator("#repeats")).toHaveText("2");
  await expect(page.locator("#status")).toBeEmpty();
});

test("missing Responses items interrupt repeats until the stream is repaired", async ({page}) => {
  await open(page);
  const rows = (await readFile("examples/openai-responses.jsonl","utf8")).split("\n");
  const broken = JSON.parse(rows[1]);
  broken.item = {text:"private-marker"};
  await upload(page,[rows[0],JSON.stringify(broken),rows[2]].join("\n"));
  await expect(page.locator("#status")).toContainText("Invalid response output item");
  await expect(page.locator("#total")).toHaveText("2");
  await expect(page.locator("#repeats")).toHaveText("0");
  await page.locator("#language").click();
  await expect(page.locator("#status")).toContainText("Élément de sortie invalide");
  await expect(page.locator("body")).not.toContainText("private-marker");
  await upload(page,rows.slice(0,3).join("\n"));
  await expect(page.locator("#repeats")).toHaveText("2");
  await expect(page.locator("#status")).toBeEmpty();
});

test("invalid Responses status warns before the corrected call is counted", async ({page}) => {
  await open(page);
  const sample = await readFile("examples/openai-responses.jsonl","utf8");
  const first = JSON.parse(sample.split("\n")[0]);
  first.item.status = false;
  first.item.arguments = '{"path":"private-marker"}';
  await upload(page,JSON.stringify(first) + "\n" + sample);
  await expect(page.locator("#status")).toContainText("Invalid tool status");
  await expect(page.locator("#total")).toHaveText("3");
  await expect(page.locator("#repeats")).toHaveText("2");
  await expect(page.locator("body")).not.toContainText("private-marker");
  await page.locator("#language").click();
  await expect(page.locator("#status")).toContainText("Statut d’outil invalide");
});

test("event stream warnings guide a private retry with completed Responses objects", async ({page}) => {
  await page.setViewportSize({width:320,height:740});
  await open(page);
  const sample = await readFile("examples/openai-responses.jsonl","utf8");
  await upload(page,'event: private-marker\ndata: '+sample.split("\n")[0]+"\n\ndata: [DONE]");
  await expect(page.locator("#status")).toContainText("without SSE framing");
  await page.locator("#failed-summary").press("Enter");
  await expect(page.locator("#failed-lines li")).toHaveCount(3);
  await page.locator("#language").click();
  await expect(page.locator("#failed-lines li").last()).toContainText("sans les préfixes SSE");
  await expect(page.locator("body")).not.toContainText("private-marker");
  await upload(page,sample);
  await expect(page.locator("#total")).toHaveText("3");
  await expect(page.locator("#repeats")).toHaveText("2");
  await expect(page.locator("#failed-summary")).toBeHidden();
});

test("quoted event warnings stay private and clear after a JSONL retry", async ({page}) => {
  await open(page);
  const sample = await readFile("examples/codex.jsonl","utf8");
  const quoted = JSON.stringify('{"private-marker":true}');
  await upload(page,quoted,"#baseline");
  const baseline = page.locator("#baseline");
  await expect(baseline).toHaveAccessibleDescription(/JSON string detected/);
  await page.locator("#language").click();
  await expect(baseline).toHaveAccessibleDescription(/Chaîne JSON détectée/);
  await expect(page.locator("body")).not.toContainText("private-marker");
  await upload(page,sample,"#baseline");
  await expect(baseline).toHaveAccessibleDescription(/Codex.*3/);
  await expect(page.locator("#status")).toBeEmpty();
});

test("array imports explain JSONL layout privately and recover on retry", async ({page}) => {
  await page.setViewportSize({width:320,height:740});
  await open(page);
  await upload(page,'[{"private-marker":true}]');
  await expect(page.locator("#status")).toContainText("one event object per line");
  await expect(page.locator("body")).not.toContainText("private-marker");
  await page.locator("#language").click();
  await expect(page.locator("#status")).toContainText("Tableau JSON détecté");
  await upload(page,'[\n{"private-marker":true}\n]');
  await expect(page.locator("#status")).toContainText("Crochet de tableau isolé");
  await expect(page.locator("#total")).toHaveText("80");
  await page.locator("#file").setInputFiles("examples/codex.jsonl");
  await expect(page.locator("#total")).toHaveText("3");
  await expect(page.locator("#status")).toBeEmpty();
});

test("failed imports let keyboard users review up to 20 localized errors privately", async ({page}) => {
  await page.setViewportSize({width:320,height:740});
  await open(page);
  const status = page.locator("#status");
  await upload(page,"\n{private text\nnull");
  await expect(status).toContainText("Line 2 · Invalid JSON line.");
  await expect(status).not.toContainText("private");
  const summary = page.locator("#failed-summary");
  const errors = page.locator("#failed-lines li");
  await expect(summary).toHaveText("Failed session import · errors shown: 2 / 2");
  const shortcuts = page.locator("#shortcuts");
  await shortcuts.locator("summary").press("Enter");
  await expect(shortcuts).toContainText("Escape to return to Open JSONL or Compare file");
  await summary.press("Enter");
  await expect(errors).toHaveText(["Line 2 · Invalid JSON line","Line 3 · Invalid event or tool fields"]);
  await summary.press("Escape");
  await expect(page.locator("#file")).toBeFocused();
  await expect(errors.first()).toBeHidden();
  await summary.press("Enter");
  await page.locator("#language").click();
  await expect(status).toContainText("Ligne 2 · Ligne JSON invalide.");
  await expect(shortcuts).toContainText("Échap pour revenir à Ouvrir un JSONL ou à Comparer un fichier");
  await expect(errors.last()).toBeVisible();
  await expect(errors.last()).toHaveText("Ligne 3 · Champs d’événement ou d’outil invalides");
  await upload(page,"private text\n".repeat(21),"#baseline");
  await expect(summary).toHaveText("Échec de l’import de la référence · erreurs affichées : 20 / 21");
  await expect(errors.first()).toBeHidden();
  await summary.press("Space");
  await expect(errors).toHaveCount(20);
  await expect(errors.last()).toHaveText("Ligne 20 · Ligne JSON invalide");
  await expect(page.locator("#failed-import p")).toContainText("Appuyez sur Échap");
  await expect(page.locator("#failed-import")).not.toContainText("private");
  expect(await page.locator("html").evaluate(root => root.scrollWidth)).toBe(320);
  await summary.press("Escape");
  await expect(page.locator("#baseline")).toBeFocused();
  await expect(errors.first()).toBeHidden();
  await expect(summary).toBeVisible();
  await upload(page,"{}\n\nnull","#baseline");
  await expect(status).toContainText("Échec de l’import de la référence");
  await expect(status).toContainText("Ligne 3 · Champs d’événement ou d’outil invalides.");
  await expect(summary).toBeHidden();
  await expect(errors).toHaveCount(0);
  await expect(page.locator("#total")).toHaveText("80");
  expect(await page.locator("html").evaluate(root => root.scrollWidth)).toBe(320);
  await upload(page,"{}");
  await expect(status).toContainText("Aucun appel reconnu");
  await expect(status).not.toContainText("Ligne 3");
});

test("corrupt input preserves the previous session and identifies the encoding problem", async ({page}) => {
  await page.setViewportSize({width:320,height:740});
  await open(page);
  const link = page.locator("#encoding-link");
  await expect(link).toBeHidden();
  await upload(page,Buffer.from([0x7b, 0x22, 0xff, 0x22, 0x7d]));
  await expect(page.locator("#status")).toContainText("Invalid UTF-8");
  await page.getByRole("link",{name:"How to fix UTF-8 errors"}).press("Enter");
  const help = page.locator("#encoding-help");
  await expect(help).toBeFocused();
  await expect(help).toContainText("save a copy as UTF-8");
  await expect(page.locator("#total")).toHaveText("80");
  await page.locator("#language").click();
  await expect(page.locator("#status")).toContainText("Encodage UTF-8 invalide");
  await page.getByRole("link",{name:"Corriger les erreurs UTF-8"}).press("Enter");
  await expect(help).toBeFocused();
  await expect(help).toContainText("enregistrez une copie en UTF-8");
  await expect(page.locator("#encoding-return")).toContainText("Échap");
  await help.press("Escape");
  await expect(page.locator("#file")).toBeFocused();
  expect(await page.locator("html").evaluate(root => root.scrollWidth)).toBe(320);
  await upload(page,"{");
  await expect(page.locator("#status")).toContainText("Ligne 1");
  await expect(link).toBeHidden();
  await expect(page.locator("#encoding-return")).toBeHidden();
  await expect(help).not.toHaveAttribute("aria-keyshortcuts","Escape");
});

test("an empty ZIP suggests a fresh export and preserves the baseline until retry", async ({page}) => {
  await open(page);
  const baseline = page.locator("#baseline");
  await baseline.setInputFiles("examples/codex.jsonl");
  await expect(page.locator("#comparison")).toContainText("Codex");
  const buffer = Buffer.alloc(22);
  buffer.set([80,75,5,6]);
  await baseline.setInputFiles({name:"empty.zip",mimeType:"application/zip",buffer});
  await expect(baseline).toHaveAccessibleDescription(/ZIP archive appears empty.*Codex/);
  await page.locator("#language").click();
  await expect(baseline).toHaveAccessibleDescription(/archive ZIP semble vide.*Codex/);
  await expect(page.locator("#encoding-link")).toBeHidden();
  await baseline.setInputFiles("examples/claude-code.jsonl");
  await expect(page.locator("#comparison")).toContainText("Claude Code");
  await expect(page.locator("#status")).toBeEmpty();
});

test("gzip replacements explain extraction and keep the active session", async ({page}) => {
  await open(page);
  const sample = await readFile("examples/codex.jsonl");
  await upload(page,require("node:zlib").gzipSync(sample));
  await expect(page.locator("#status")).toContainText("Decompress the file locally");
  await expect(page.locator("#encoding-link")).toBeHidden();
  await expect(page.locator("#total")).toHaveText("80");
  await page.locator("#language").click();
  await expect(page.locator("#file")).toHaveAccessibleDescription(/Décompressez le fichier localement/);
  await upload(page,sample);
  await expect(page.locator("#total")).toHaveText("3");
  await expect(page.locator("#status")).toBeEmpty();
});

test("encoding help identifies UTF-16 and UTF-32 exports before retry", async ({page}) => {
  await open(page);
  await upload(page,Buffer.from("\ufeff{}","utf16le"));
  await expect(page.locator("#file")).toHaveAccessibleDescription(/UTF-16 byte order mark detected/);
  await page.locator("#language").click();
  await expect(page.locator("#status")).toContainText("UTF-16 détectée");
  await upload(page,Buffer.from([0,0,254,255,0,0,0,123]),"#baseline");
  await expect(page.locator("#baseline")).toHaveAccessibleDescription(/UTF-32 détectée/);
  await page.locator("#encoding-link").press("Enter");
  await page.keyboard.press("Escape");
  await expect(page.locator("#baseline")).toBeFocused();
  await expect(page.locator("#total")).toHaveText("80");
  await page.locator("#baseline").setInputFiles("examples/codex.jsonl");
  await expect(page.locator("#comparison")).toContainText("Codex");
  await expect(page.locator("#encoding-link")).toBeHidden();
});

test("incomplete final UTF-8 characters offer a re-export hint and preserve the comparison", async ({page}) => {
  await open(page);
  const baseline = page.locator("#baseline");
  await baseline.setInputFiles("examples/codex.jsonl");
  await expect(page.locator("#comparison")).toContainText("Codex");
  const truncated = Buffer.from('{"path":"private-marker-雪').subarray(0,-1);
  await upload(page,truncated,"#baseline");
  await expect(baseline).toHaveAccessibleDescription(/file ends mid-character.*previous baseline.*Codex/);
  await expect(page.locator("#encoding-link")).toBeVisible();
  await page.locator("#encoding-link").press("Enter");
  await expect(page.locator("#encoding-help")).toHaveAttribute("aria-keyshortcuts","Escape");
  await page.keyboard.press("Escape");
  await expect(baseline).toBeFocused();
  const status = page.locator("#status");
  await expect(status).not.toContainText("private-marker");
  await page.locator("#language").click();
  await expect(status).toContainText("Le dernier caractère est incomplet. Exportez à nouveau le journal complet.");
  await upload(page,truncated);
  await expect(page.locator("#file")).toHaveAccessibleDescription(/dernier caractère est incomplet.*Démo/);
  await expect(page.locator("#comparison")).toContainText("Codex");
  await page.locator("#file").setInputFiles("examples/claude-code.jsonl");
  await expect(page.locator("#total")).toHaveText("5");
  await expect(status).toBeEmpty();
  await expect(page.locator("#encoding-link")).toBeHidden();
});

test("relaxed mode updates estimates and returns to exact matching",async ({page}) => {
  await open(page);
  const rows = [1,2].map(timeout => JSON.stringify({
    role:"assistant",timestamp:"2026-01-01T00:00:0" + timeout + "Z",
    content:[{type:"tool_use",name:"Bash",input:{command:"ls",timeout}}]
  }));
  await upload(page,rows.join("\n"));
  await expect(page.locator("#count")).toHaveText("0");
  await page.locator("#near").check();
  await expect(page.locator("#rate")).toHaveText("Repeat rate · 50%");
  await expect(page.locator("#estimate")).toContainText("~1 s");
  await expect(page.locator("#estimate")).toContainText("Share of argument tokens: 50%");
  await expect(page.locator("#loop-estimate")).toContainText("~1 s");
  await expect(page.locator("#loop-estimate")).toContainText("7 argument tokens");
  await page.locator("#detail summary").click();
  await expect(page.locator("#detail details")).toContainText('#2 · Line 2  {"timeout":2}');
  await expect(page.locator("#count")).toHaveText("1");
  await page.locator("#near").uncheck();
  await expect(page.locator("#count")).toHaveText("0");
  await expect(page.locator("#loop-estimate")).toBeEmpty();
  await expect(page.locator("#rate")).toHaveText("Repeat rate · 0%");
  await expect(page.locator("#estimate")).toContainText("Share of argument tokens: 0%");
  await page.locator("#language").click();
  await upload(page,JSON.stringify({role:"assistant",content:[{type:"tool_use",name:"Read"}]}));
  await expect(page.locator("#estimate")).toContainText("Part des jetons d’arguments : indisponible");
});

test("selected loop estimates update across loops and language changes", async ({page}) => {
  await open(page);
  const estimate = page.locator("#loop-estimate");
  await expect(estimate).toContainText("time unavailable");
  const first = await estimate.innerText();
  await page.locator("#list button").nth(1).click();
  await expect(estimate).toContainText("time unavailable");
  expect(await estimate.innerText()).not.toBe(first);
  await page.locator("#language").click();
  await expect(estimate).toContainText("Cette boucle");
  await expect(estimate).toContainText("durée indisponible");
});

test("filter, search and paginate without changing totals", async ({page}) => {
  await open(page);
  await page.locator("#category").selectOption("Search");
  await expect(page.locator("#list button")).toHaveCount(1);
  await page.locator("#search").fill("absent");
  await expect(page.locator("#list button")).toHaveCount(0);
  await expect(page.locator("#count")).toHaveText("3");
  await expect(page.locator("#limited")).toHaveText("Matching loops · 0");
  await expect(page.locator("#note")).toHaveText("No loops match these filters.");
  await page.locator("#language").click();
  await expect(page.locator("#note")).toContainText("Aucune boucle");
  await page.getByRole("button",{name:"Effacer les filtres"}).click();
  await expect(page.locator("#search")).toBeFocused();
  await expect(page.locator("#list button")).toHaveCount(3);
  await expect(page.locator("#clear-filters")).toBeDisabled();
  const rows = Array.from({length:202},(_,index) => JSON.stringify({
    role:"assistant",content:[{type:"tool_use",name:"Read",input:{path:String(Math.floor(index/2))}}]
  }));
  await upload(page,rows.join("\n"));
  await expect(page.locator("#limited")).toHaveText("Boucles correspondantes · 1–100 / 101");
  await page.locator("#next").click();
  await expect(page.locator("#list button")).toHaveCount(1);
  await expect(page.locator("#detail")).toContainText("100");
  await expect(page.locator("#limited")).toHaveText("Boucles correspondantes · 101 / 101");
  const buttons = page.locator("#list button");
  await expect(buttons.first()).toBeFocused();
  await page.locator("#previous").click();
  await expect(buttons).toHaveCount(100);
  await expect(buttons.first()).toBeFocused();
  await page.keyboard.press("End");
  await page.keyboard.press("PageDown");
  await expect(buttons).toHaveCount(1);
  await expect(buttons.first()).toBeFocused();
  await expect(page.locator("#detail")).toContainText("100");
  await page.keyboard.press("PageUp");
  await expect(buttons).toHaveCount(100);
  await expect(buttons.first()).toBeFocused();
});

test("sort loops by repeated calls or measured time without changing the totals", async ({page}) => {
  await open(page);
  const rows = (label, time) => JSON.stringify({
    role:"assistant",timestamp:`2026-01-01T00:00:${String(time).padStart(2,"0")}Z`,
    content:[{type:"tool_use",name:"Bash",input:{command:label}}]
  });
  await upload(page, [
    rows("slow",0),rows("slow",10),
    rows("fast",11),rows("fast",12),rows("fast",13)
  ].join("\n"));
  const buttons = page.locator("#list button");
  await expect(buttons.first()).toContainText("1–2");
  await page.locator("#sort").selectOption("repeats");
  await expect(buttons.first()).toContainText("3–5");
  await page.locator("#sort").selectOption("time");
  await expect(buttons.first()).toContainText("1–2");
  await expect(page.locator("#repeats")).toHaveText("3");
  await page.locator("#language").click();
  await expect(page.locator("#sort")).toHaveValue("time");
  await expect(buttons.first()).toContainText("Appels 1–2");
  await expect(buttons.locator("small")).toHaveText(["~10 s","~2 s"]);
});

test("time sorting computes each loop estimate at most once across filter changes", async ({page}) => {
  await open(page);
  const rows = Array.from({length:600}, (_, i) => JSON.stringify({
    role:"assistant", content:[{type:"tool_use",name:"Read",input:{path:"page-" + Math.floor(i/2)}}]
  }));
  await upload(page, rows.join("\n"));
  await expect(page.locator("#count")).toHaveText("300");
  await page.evaluate(() => {
    const original = window.summarize;
    window.estimateCount = 0;
    window.summarize = (calls, loops, ...options) => {
      if (loops.length === 1) window.estimateCount++;
      return original(calls, loops, ...options);
    };
  });
  await page.locator("#sort").selectOption("time");
  await page.locator("#search").fill("page-2");
  await page.locator("#search").clear();
  await page.locator("#next").click();
  await expect(page.locator("#detail")).toContainText("page-100");
  expect(await page.evaluate(() => window.estimateCount)).toBeLessThanOrEqual(300);
});

test("baseline comparison keeps current session and clears on request", async ({page}) => {
  await open(page);
  await upload(page, JSON.stringify({role:"assistant", content:[
    {type:"tool_use",name:"Read",input:{path:"a"}}
  ]}), "#baseline");
  await expect(page.locator("#comparison")).toContainText("Change +19");
  await expect(page.locator("#comparison")).toContainText("23.8% / 0%");
  await expect(page.locator("#comparison")).toContainText("Rate change (percentage points) +23.75");
  await expect(page.locator("#comparison")).toContainText(/Estimated change: \+\d+ argument tokens · time unavailable/);
  await page.locator("#language").click();
  await page.setViewportSize({width:320,height:700});
  await expect(page.locator("#comparison")).toContainText("Écart de taux (points de pourcentage) +23,75");
  expect(await page.locator("html").evaluate(root => root.scrollWidth)).toBe(320);
  await expect(page.locator("#comparison")).toContainText(/Taux de répétition.*23,8\s*%/);
  await expect(page.locator("#total")).toHaveText("80");
  await page.locator("#clear").click();
  await expect(page.locator("#comparison")).toBeEmpty();
});

test("path search accepts either separator while keeping original paths and loop signatures", async ({page}) => {
  await open(page);
  const row = path => JSON.stringify({
    role:"assistant", content:[{type:"tool_use",name:"Read",input:{file_path:path}}]
  });
  const posix = "example/config.ts";
  const windows = "example\\config.ts";
  await upload(page,[posix,posix,windows,windows].map(row).join("\n"));
  await expect(page.locator("#count")).toHaveText("2");
  for (const query of [posix,windows]) {
    await page.locator("#search").fill(query);
    await expect(page.locator("#list button")).toHaveCount(2);
    await page.locator("#list button").nth(1).click();
    await expect(page.locator("#detail")).toContainText(windows);
  }
});

test("keyboard theme toggle keeps the selected loop on narrow screens", async ({page}) => {
  await page.setViewportSize({width:320,height:700});
  await open(page);
  await page.locator("#list button").nth(1).click();
  await page.locator("#theme").press("Space");
  await expect(page.locator("html")).toHaveClass("light");
  await expect(page.locator("#list button").nth(1)).toHaveAttribute("aria-pressed","true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("timeline exposes category counts and selection as accessible text", async ({page}) => {
  await open(page);
  const counts = await page.locator("#legend span").allTextContents();
  expect(counts.reduce((n,text) => n + Number(text.split(" ")[1]),0)).toBe(80);
  await expect(page.getByRole("img")).toHaveAccessibleDescription(/Read.*Selected/);
  /* global session */
  const original = await page.evaluateHandle(() => session.categoryCounts);
  await page.locator("#language").click();
  expect(await page.evaluate(counts => !!counts && counts === session.categoryCounts,original)).toBe(true);
  await upload(page,JSON.stringify({role:"assistant",content:[{type:"tool_use",name:"read",input:{}}]}));
  await expect(page.locator("#total")).toHaveText("1");
  await expect(page.locator("#legend span").first()).toHaveText(/ 1$/);
});

test("forced colors use system ink and highlight while preserving PNG exports", async ({page,browserName}) => {
  test.skip(browserName !== "chromium","Chromium supports forced-color emulation in CI.");
  await open(page);
  const png = await exportImage(page);
  await page.emulateMedia({forcedColors:"active"});
  await expect.poll(() => page.locator("canvas").evaluate(canvas => {
    const ctx = canvas.getContext("2d");
    const pixel = (x,y) => Array.from(ctx.getImageData(x,y,1,1).data);
    const selected = parseInt(document.querySelector("#range").textContent.match(/\d+/)[0],10) - 1;
    const x = Math.floor((selected + 0.5) * canvas.width / 80);
    const actual = [pixel(0,Math.floor(canvas.height / 2)),pixel(x,canvas.height - 2)];
    for (const [i,color] of ["CanvasText","Highlight"].entries()) {
      ctx.fillStyle = color;
      ctx.clearRect(i,0,1,1);
      ctx.fillRect(i,0,1,1);
      if (String(pixel(i,0)) !== String(actual[i])) return false;
    }
    return true;
  })).toBe(true);
  expect((await exportImage(page)).equals(png)).toBe(true);
});

test("keyboard zoom follows loop selection and leaves the summary PNG unchanged", async ({page}) => {
  await open(page);
  const original = await exportImage(page);
  const zoom = page.getByRole("button", {name:"Zoom to selected loop"});
  await expect(zoom).toHaveAccessibleDescription("Selected · calls 19–33");
  const chart = page.getByRole("img");
  await zoom.press("Space");
  await expect(zoom).toHaveAttribute("aria-pressed", "true");
  const scope = page.locator("#export-scope");
  await expect(scope).toBeVisible();
  await expect(page.locator("#save")).toHaveAccessibleDescription(/outside the zoomed timeline/);
  await expect(chart).toHaveAccessibleDescription(/^Read 5 Search 5 Edit 0 Run 5 Other 0 Zoomed · calls 19–33$/);
  await expect(page.getByRole("toolbar")).toHaveAccessibleDescription(/Page Up and Page Down/);
  const loops = page.getByRole("toolbar").getByRole("button");
  await loops.first().press("ArrowDown");
  await expect(chart).toHaveAccessibleDescription(/^Read 0 Search 0 Edit 0 Run 4 Other 0 Zoomed · calls 49–52$/);
  await expect(zoom).toHaveAccessibleDescription("Zoomed · calls 49–52");
  expect((await exportImage(page)).equals(original)).toBe(true);
  await zoom.press("Space");
  await expect(chart).toHaveAccessibleDescription(/Selected · calls 49–52/);
  await expect(scope).toBeHidden();
  await zoom.press("Space");
  await page.locator("#language").click();
  await expect(scope).toContainText("hors de la zone agrandie");
  await expect(page.locator("#zoom")).toHaveAccessibleDescription("Agrandissement · appels 49–52");
  await page.locator("#language").click();
  await page.locator("#search").fill("absent");
  await expect(zoom).toBeDisabled();
  await expect(zoom).toHaveAccessibleDescription("All calls");
  await expect(scope).toContainText("results hidden by filters");
  await expect(chart).toHaveAccessibleDescription(/All calls/);
});

test("language navigation keeps keyboard focus on the current loop and expanded changes", async ({page}) => {
  await open(page,"looplens.html");
  const selected = page.locator('#list [aria-pressed="true"]');
  await selected.press("ArrowDown");
  const second = page.locator("#list button").nth(1);
  await expect(second).toBeFocused();
  await page.evaluate(() => { location.hash = "fr"; });
  await expect(page.locator("html")).toHaveAttribute("lang","fr");
  await expect(second).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#detail")).toBeFocused();

  await page.locator("#file").setInputFiles("examples/near-match.jsonl");
  await expect(page.locator("#total")).toHaveText("2");
  await page.locator("#near").check();
  const summary = page.locator("#detail summary");
  await summary.press("Enter");
  await page.goBack();
  await expect(page.locator("html")).toHaveAttribute("lang","en");
  await expect(summary).toBeFocused();
  await expect(page.locator("#detail details")).toHaveAttribute("open","");
  await page.keyboard.press("Escape");
  await expect(selected).toBeFocused();
});

test("standalone language bookmarks survive reload without adding history entries", async ({page}) => {
  await open(page,"looplens.html");
  const viewer = page.url();
  const length = await page.evaluate(() => history.length);
  for (const language of ["fr","en"]) {
    await page.locator("#file").setInputFiles("examples/openai-mcp.jsonl");
    await expect(page.locator("#total")).toHaveText("2");
    await page.locator("#language").click();
    await expect(page).toHaveURL(viewer + "#" + language);
    await expect(page.locator("#total")).toHaveText("2");
    expect(await page.evaluate(() => history.length)).toBe(length);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang",language);
    await expect(page.locator("#total")).toHaveText("80");
    await expect(page.locator("#diagnostics")).toBeHidden();
  }
});

test("French switch preserves filters, selection and raw tool data", async ({page}) => {
  await open(page,"looplens.html");
  await expect(page.locator("html")).toHaveAttribute("lang","en");
  await page.locator("#search").fill("status");
  await page.locator("#language").click();
  await expect(page.locator("html")).toHaveAttribute("lang","fr");
  await expect(page.locator("#demo")).toHaveText("Charger la démo");
  await expect(page.locator("#search")).toHaveValue("status");
  await expect(page.locator("#detail")).toContainText("git status --short");
  await expect(page.locator("#list button")).toContainText("Appels");
  await upload(page,"{");
  await expect(page.locator("#status")).toContainText("Aucun appel");
  await page.locator("#language").click();
  await expect(page.locator("#demo")).toHaveText("Load demo");
});

test("loop toolbar has one tab stop and follows vertical arrow keys", async ({page}) => {
  await open(page);
  const items = page.getByRole("toolbar").getByRole("button");
  await items.first().focus();
  for (const [key,index] of [["ArrowDown",1],["End",2],["ArrowUp",1],["Home",0]]) {
    await page.keyboard.press(key);
    await expect(items.nth(index)).toBeFocused();
    await expect(items.nth(index)).toHaveAttribute("aria-pressed","true");
    await expect(page.locator('#list [tabindex="0"]')).toHaveCount(1);
  }
});

test("demo has no automated accessibility violations in either theme", async ({page}) => {
  const {AxeBuilder} = require("@axe-core/playwright");
  await open(page);
  for (const theme of ["dark","light"]) {
    if (theme === "light") {
      await page.locator("#theme").click();
      await page.locator("#language").click();
      await page.setViewportSize({width:390,height:844});
    }
    const result = await new AxeBuilder({page}).analyze();
    const failures = result.violations.map(rule => ({
      rule:rule.id,
      targets:rule.nodes.map(node => node.target)
    }));
    expect(failures,theme).toEqual([]);
  }
});

test("view changes keep both session warnings and the active query", async ({page}) => {
  await open(page);
  const row = JSON.stringify({role:"assistant",content:[{type:"tool_use",name:"Read",input:{path:"index"}}]});
  await upload(page,["{",row,row].join("\n"));
  await expect(page.locator("#total")).toHaveText("2");
  await upload(page,["","{","{",row].join("\n"),"#baseline");
  await expect(page.locator("#status")).toContainText("baseline lines: 2 (first at line 2)");
  await page.locator("#search").fill("index");
  await page.locator("#near").check();
  await page.locator("#language").click();
  await expect(page.locator("#search")).toHaveValue("index");
  await expect(page.locator("#status")).toContainText("ignorées : 1 (première à la ligne 1)");
  await expect(page.locator("#status")).toContainText("ignorées : 2 (première à la ligne 2)");
});

test("clear private data drops imported calls, search and baseline", async ({page}) => {
  await open(page);
  const row = JSON.stringify({role:"assistant",content:[{type:"tool_use",name:"Read",input:{path:"personal.txt"}}]});
  await upload(page,row + "\n" + row);
  await expect(page.locator("#detail")).toContainText("personal.txt");
  await page.locator("#search").fill("personal");
  await upload(page,row,"#baseline");
  await expect(page.locator("#comparison")).toContainText("Baseline");
  await page.locator("#reset").click();
  await expect(page.locator("#search")).toHaveValue("");
  await expect(page.locator("#comparison")).toBeEmpty();
  await expect(page.locator("body")).not.toContainText("personal.txt");
  await expect(page.locator("#total")).toHaveText("80");
});

test("cancel an in-flight import without replacing the visible session", async ({page}) => {
  await open(page);
  const initial = await page.evaluate(() => {
    const input = document.querySelector("#file");
    const transfer = new DataTransfer();
    transfer.items.add(new File(["{}"],"example.jsonl"));
    input.files = transfer.files;
    input.dispatchEvent(new Event("change"));
    const progress = document.querySelector("progress");
    const before = [progress.hidden, progress.value, progress.max];
    document.querySelector("#cancel").click();
    return before;
  });
  expect(initial).toEqual([false, 0, 2]);
  await expect(page.locator("progress")).toBeHidden();
  await expect(page.locator("#cancel")).toBeHidden();
  await expect(page.locator("#file")).toBeFocused();
  await expect(page.locator("#total")).toHaveText("80");
  await expect(page.locator("#status")).toHaveText("Import cancelled.");
  await page.locator("#language").click();
  await expect(page.locator("#status")).toHaveText("Importation annulée.");
  await page.locator("#demo").click();
  await expect(page.locator("#status")).toBeEmpty();
});

test("large on-disk logs give the same counts in the browser and CLI", async ({page}, testInfo) => {
  const {appendFile,rm} = require("node:fs/promises");
  const {execFileSync} = require("node:child_process");
  const path = testInfo.outputPath("synthetic.jsonl");
  const call = JSON.stringify({type:"response_item",payload:{
    type:"function_call",name:"exec_command",arguments:JSON.stringify({cmd:"npm test"})
  }});
  const output = JSON.stringify({type:"response_item",payload:{
    type:"function_call_output",output:"x".repeat(1024*1024)
  }});
  try {
    for (let i = 0; i < 34; i++) await appendFile(path,call + "\n" + output + "\n");
    const cli = JSON.parse(execFileSync(process.execPath,["cli.js","--json",path],{encoding:"utf8"}));
    expect(cli.session.repeats).toBe(33);
    const portable = testInfo.outputPath("release.html");
    await copyFile("looplens.html",portable);
    await open(page,portable);
    await page.locator("#file").setInputFiles(path);
    await expect(page.locator("#total")).toHaveText(String(cli.session.calls),{timeout:15000});
    await expect(page.locator("#count")).toHaveText(String(cli.session.loops));
    await expect(page.locator("#repeats")).toHaveText(String(cli.session.repeats));
  } finally {
    await rm(path,{force:true});
  }
});

test("long tool names and arguments stay searchable beyond bounded previews", async ({page}) => {
  await open(page);
  const name = "x".repeat(99) + "𠮷" + "a".repeat(50000) + "suffix";
  const path = "p".repeat(499) + "𠮷" + "b".repeat(50000) + ".ts";
  const row = JSON.stringify({role:"assistant",content:[{type:"tool_use",name,input:{path}}]});
  await upload(page, [row,row].join("\n"));
  await page.locator("#search").fill("suffix");
  await expect(page.locator("#detail b")).toHaveText("x".repeat(99) + "…");
  await page.locator("#search").fill(".ts");
  await expect(page.locator("#detail span")).toHaveText("p".repeat(499) + "…");
});

test("sorting keeps the current loop visible without moving focus", async ({page}) => {
  await open(page);
  const row = path => JSON.stringify({role:"assistant", content:[{type:"tool_use", name:"Read", input:{path}}]});
  const lines = [row("first"),row("first")];
  for (let i = 0; i < 30; i++) lines.push(row(i),row(i),row(i));
  await upload(page,lines.join("\n"));
  await expect(page.locator("#detail")).toContainText("first");
  await page.locator("#sort").focus();
  await page.locator("#sort").selectOption("repeats");
  await expect(page.locator("#sort")).toBeFocused();
  await expect(page.locator("#detail")).toContainText("first");
  const visible = await page.locator("#list").evaluate(list => {
    const item = list.querySelector('[aria-pressed="true"]').getBoundingClientRect();
    const bounds = list.getBoundingClientRect();
    return item.top >= bounds.top && item.bottom <= bounds.bottom + 1;
  });
  expect(visible).toBe(true);
});

test("mixed-source titles include every format once in encounter order", async ({page}) => {
  await open(page);
  const claude = JSON.stringify({type:"assistant",message:{content:[{type:"tool_use",name:"Read",input:{}}]}});
  const codex = JSON.stringify({type:"response_item",payload:{type:"function_call",name:"read",arguments:"{}"}});
  await upload(page,[claude,codex,claude].join("\n"));
  await expect(page.locator("#name")).toHaveText("Claude Code + Codex");
  await upload(page,[codex,claude].join("\n"),"#baseline");
  await expect(page.locator("#comparison")).toContainText("Baseline · Codex + Claude Code");
  await page.locator("#language").click();
  await expect(page.locator("#comparison")).toContainText("Référence · Codex + Claude Code");
});

test("near matches are computed once per import across view changes", async ({page}) => {
  await open(page);
  const row = JSON.stringify({type:"tool_use",tool_id:"a",tool_name:"read",parameters:{timeout:1000}});
  await upload(page,row,"#baseline");
  await expect(page.locator("#comparison")).toContainText("Gemini CLI");
  await page.evaluate(() => {
    const detect = window.findLoops;
    window.nearScans = 0;
    window.findLoops = (calls, near) => {
      if (near) window.nearScans++;
      return detect(calls,near);
    };
  });
  await page.locator("#near").check();
  await page.locator("#language").click();
  await page.locator("#near").uncheck();
  await page.locator("#near").check();
  // Only the baseline has retry metadata. The demo already has exact loops.
  expect(await page.evaluate(() => window.nearScans)).toBe(1);
  await upload(page,row);
  await expect(page.locator("#total")).toHaveText("1");
  expect(await page.evaluate(() => window.nearScans)).toBe(2);
  const distinct = ["a","b"].map(path => JSON.stringify({type:"tool_use",tool_id:path,tool_name:"read",parameters:{path}}));
  await upload(page,distinct.join("\n"));
  await expect(page.locator("#total")).toHaveText("2");
  await expect(page.locator("#repeats")).toHaveText("0");
  expect(await page.evaluate(() => window.nearScans)).toBe(2);
});

test("a delayed first import cannot replace the latest selected session", async ({page}) => {
  await open(page);
  await page.evaluate(() => {
    window.cancelledOldImport = false;
    window.delayed = new ReadableStream({
      cancel() { window.cancelledOldImport = true; }
    });
    window.oldImport = window.load({size:123,stream:() => window.delayed});
  });
  await expect(page.locator("#import-progress")).toBeVisible();
  const row = JSON.stringify({role:"assistant",content:[{type:"tool_use",name:"Read",input:{path:"current"}}]});
  await upload(page,[row,row].join("\n"));
  await expect(page.locator("#detail")).toContainText("current");
  await expect.poll(() => page.evaluate(() => [window.cancelledOldImport,window.delayed.locked]))
    .toEqual([true,false]);
  await expect(page.locator("#total")).toHaveText("2");
  await expect(page.locator("#detail")).toContainText("current");
  await expect(page.locator("#status")).toBeEmpty();
  await expect(page.locator("#import-progress")).toBeHidden();
});

test("clearing a baseline leaves the current import running", async ({page}) => {
  await open(page);
  await page.locator("#baseline").setInputFiles("examples/gemini-cli.jsonl");
  await expect(page.locator("#comparison")).toContainText("Gemini CLI");
  await page.evaluate(() => {
    const stream = new ReadableStream({
      start(controller) {
        window.finishImport = () => {
          const row = {type:"assistant",message:{content:[{type:"tool_use",name:"Read",input:{}}]}};
          controller.enqueue(new TextEncoder().encode(JSON.stringify(row)));
          controller.close();
        };
      }
    });
    window.load({size:100,stream:() => stream});
  });
  await page.locator("#clear").click();
  await expect(page.locator("#comparison")).toBeEmpty();
  await expect(page.locator("#import-progress")).toBeVisible();
  await expect(page.locator("#baseline")).toBeFocused();
  await page.evaluate(() => window.finishImport());
  await expect(page.locator("#total")).toHaveText("1");
  await expect(page.locator("#import-progress")).toBeHidden();
});

test("Escape cancels only the import belonging to the focused file selector", async ({page}) => {
  await open(page);
  const help = page.locator("#shortcuts");
  await help.locator("summary").press("Enter");
  await expect(help).toContainText("press Escape on the file selector");
  for (const comparing of [false,true]) {
    const active = page.locator(comparing ? "#baseline" : "#file");
    const other = page.locator(comparing ? "#file" : "#baseline");
    await page.evaluate(comparing => {
      window.load({size:123,stream:() => new ReadableStream()},comparing);
    },comparing);
    await expect(active).toHaveAttribute("aria-keyshortcuts","Escape");
    if (comparing) await expect(help).toContainText("appuyez sur Échap dans le sélecteur");
    await expect(other).not.toHaveAttribute("aria-keyshortcuts","Escape");
    await other.press("Escape");
    await active.press("Shift+Escape");
    await expect(page.locator("#cancel")).toBeVisible();
    await active.press("Escape");
    await expect(active).toBeFocused();
    await expect(active).not.toHaveAttribute("aria-keyshortcuts","Escape");
    await expect(page.locator("#cancel")).toBeHidden();
    await expect(page.locator("#status")).toHaveText(comparing ?
      "Importation de la référence annulée." : "Import cancelled.");
    await expect(page.locator("#total")).toHaveText("80");
    await page.locator("#language").click();
  }
});

test("Escape between UTF-8 chunks discards parsed calls and releases the reader without an encoding error", async ({page}) => {
  await open(page);
  const file = page.locator("#file");
  await file.setInputFiles("examples/claude-code.jsonl");
  await expect(page.locator("#total")).toHaveText("5");
  await page.locator("#baseline").setInputFiles("examples/codex.jsonl");
  await expect(page.locator("#comparison")).toContainText("Codex");
  for (const comparing of [false,true]) {
    await page.evaluate(async comparing => {
      const row = JSON.stringify({role:"assistant",content:[{type:"tool_use",name:"Read",input:{}}]});
      const bytes = new TextEncoder().encode((row + "\n").repeat(10000) + '{"path":"雪');
      // With no prefetch, the next pull means the parser consumed the first chunk.
      await new Promise(resolve => {
        window.splitStream = new ReadableStream({
          start(controller) { controller.enqueue(bytes.subarray(0,bytes.length - 1)); },
          pull() { resolve(); }
        }, {highWaterMark:0});
        window.pendingImport = window.load({size:bytes.length,stream:() => window.splitStream},comparing);
      });
    },comparing);
    const chooser = comparing ? page.locator("#baseline") : file;
    await chooser.press("Escape");
    await page.evaluate(() => window.pendingImport);
    expect(await page.evaluate(() => window.splitStream.locked)).toBe(false);
    await expect(page.locator("#status")).toHaveText(comparing ? "Baseline import cancelled." : "Import cancelled.");
    await expect(page.locator("#total")).toHaveText("5");
    await expect(page.locator("#comparison")).toContainText("Codex");
  }
});

test("cancelling a comparison focuses the comparison file control", async ({page}) => {
  await open(page);
  await page.locator("#file").setInputFiles("examples/mixed-timing.jsonl");
  await expect(page.locator("#total")).toHaveText("5");
  await page.locator("#search").fill("read");
  await page.locator("#timing").selectOption("missing");
  await page.evaluate(() => {
    window.load({size:32 * 1024 * 1024,stream:() => new ReadableStream()},true);
  });
  await expect(page.getByRole("progressbar",{name:"Baseline bytes read"})).toBeVisible();
  await expect(page.locator("#status")).toHaveText("Reading baseline…");
  await page.locator("#language").click();
  await expect(page.getByRole("progressbar",{name:"Octets de la session de référence lus"})).toBeVisible();
  await expect(page.locator("#status")).toHaveText("Lecture de la session de référence…");
  await page.locator("#cancel").click();
  await expect(page.locator("#status")).toHaveText("Importation de la référence annulée.");
  await expect(page.locator("#baseline")).toBeFocused();
  await page.locator("#language").click();
  await expect(page.locator("#status")).toHaveText("Baseline import cancelled.");
  await expect(page.locator("#comparison")).toBeEmpty();
  await expect(page.locator("#total")).toHaveText("5");
  await expect(page.locator("#search")).toHaveValue("read");
  await expect(page.locator("#timing")).toHaveValue("missing");
  await expect(page.locator("#filtered-cost")).toContainText("Filtered repeats · 4");
});

test("search and sort remain usable on tablets in both languages", async ({page}) => {
  await open(page);
  for (const width of [701,900,1200]) {
    await page.setViewportSize({width,height:900});
    for (let i = 0; i < 2; i++) {
      for (const control of ["#search","#sort"]) {
        const box = await page.locator(control).boundingBox();
        expect(box.width).toBeGreaterThan(180);
      }
      await page.locator("#language").click();
    }
  }
});

test("keyboard users can scroll long loop details and new selections start at the top", async ({page}) => {
  await open(page);
  const row = path => JSON.stringify({role:"assistant",content:[{type:"tool_use",name:"Read",input:{path}}]});
  const block = Array.from({length:12},(_,i) => row("item-" + i));
  await upload(page,[...block,...block,row("last"),row("last")].join("\n"));
  const detail = page.getByRole("region",{name:"Repeated sequence"});
  await expect(detail).toHaveAttribute("tabindex","0");
  const first = page.locator("#list button").first();
  await first.press("Enter");
  await expect(detail).toBeFocused();
  await detail.press("PageDown");
  await expect.poll(() => detail.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  await expect(first).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(detail).toBeFocused();
  expect(await detail.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await page.locator("#list button").last().click();
  await expect(detail).toContainText("last");
  expect(await detail.evaluate(el => el.scrollTop)).toBe(0);
});

test("broadening a search or changing category keeps a matching selection", async ({page}) => {
  await open(page);
  await page.locator("#search").fill("git status");
  const details = page.locator("#detail");
  await expect(details).toContainText("git status");
  await page.locator("#search").clear();
  await expect(details).toContainText("git status");
  await page.locator("#category").selectOption("Run");
  await expect(details).toContainText("git status");
  await page.locator("#category").selectOption("Search");
  await expect(details).toContainText("npm test -- session");
});

test("long near-match runs compare every retry to the original metadata", async ({page}) => {
  await open(page);
  const row = suffix => JSON.stringify({role:"assistant",content:[{
    type:"tool_use",name:"Read",input:{path:"example",description:"a".repeat(600) + suffix}
  }]});
  const rows = [row("first"),...Array.from({length:13},() => row("other")),row("first")];
  await upload(page,rows.join("\n"));
  await expect(page.locator("#total")).toHaveText("15");
  await page.locator("#near").check();
  const summary = page.locator("#detail summary");
  await expect(summary).toHaveText("Changed arguments · 13");
  await expect(page.locator("#note")).toContainText("Exact repeats: 1 · Changed repeats: 13");
  await summary.click();
  await expect(page.locator("#detail details p")).toHaveCount(14);
  await expect(page.locator("#detail details p").last()).toHaveText(/^#14 .*…$/);
  await page.locator("#theme").click();
  await expect(page.locator("#detail details")).toHaveAttribute("open","");
  await expect(page.locator("#detail b")).toHaveCSS("color","rgb(36, 93, 174)");
  await page.locator("#language").click();
  await expect(page.locator("#detail details p").last()).toBeVisible();
  await expect(summary).not.toContainText("Changed arguments");
  await expect(page.locator("#note")).toContainText("Répétitions identiques : 1 · Répétitions modifiées : 13");
  const detail = page.locator("#detail");
  const scroll = await detail.evaluate(node => {
    node.scrollTop = node.scrollHeight;
    return node.scrollTop;
  });
  expect(scroll).toBeGreaterThan(0);
  await page.locator("#search").fill("example");
  await page.locator("#sort").selectOption("time");
  await expect(detail.locator("details")).toHaveAttribute("open","");
  expect(await detail.evaluate(node => node.scrollTop)).toBe(scroll);
});

test("near-match search includes retry descriptions on subsequent passes", async ({page}) => {
  await open(page);
  const retry = 'Retry after build "router" in C:\\démo';
  const rows = ["first",retry].map(description => JSON.stringify({
    role:"assistant",content:[{type:"tool_use",name:"Read",input:{path:"demo.ts",description}}]
  }));
  await upload(page,rows.join("\n"));
  await expect(page.locator("#total")).toHaveText("2");
  await page.locator("#near").check();
  await page.locator("#search").fill("AFTER BUILD");
  await expect(page.locator("#list button")).toHaveCount(1);
  for (const query of ['"router"', "C:\\DÉMO".normalize("NFD"), retry, JSON.stringify(retry)]) {
    await page.locator("#search").fill(query);
    await expect(page.locator("#list button")).toHaveCount(1);
  }
  await page.locator("#detail summary").click();
  await expect(page.locator("#detail")).toContainText("Retry after build");
  await page.locator("#category").selectOption("Edit");
  await expect(page.locator("#list button")).toHaveCount(0);
});

async function dropMultipleLogs(page) {
  await page.evaluate(() => {
    const dataTransfer = new DataTransfer();
    for (const name of ["one","two"]) {
      dataTransfer.items.add(new File(["{}"], name + ".jsonl"));
    }
    window.dispatchEvent(new DragEvent("drop",{dataTransfer}));
  });
}

test("a rejected multi-file drop stops older reads before they can replace the displayed data", async ({page}) => {
  await open(page);
  await page.locator("#baseline").setInputFiles("examples/codex.jsonl");
  await expect(page.locator("#comparison")).toContainText("Codex");
  for (const comparing of [false,true]) {
    await page.evaluate(comparing => {
      window.pendingStream = new ReadableStream();
      window.load({size:123,stream:() => window.pendingStream},comparing);
    },comparing);
    await expect(page.locator("#import-progress")).toBeVisible();
    await dropMultipleLogs(page);
    await expect(page.locator("#status")).toContainText("Drop one session file at a time");
    await expect(page.locator("#status")).toContainText(comparing ? "Baseline import cancelled." : "Import cancelled.");
    await page.locator("#language").click();
    await expect(page.locator("#status")).toContainText(comparing ?
      "Importation de la référence annulée." : "Importation annulée.");
    await page.locator("#language").click();
    await expect(page.locator("#import-progress")).toBeHidden();
    await expect.poll(() => page.evaluate(() => window.pendingStream.locked)).toBe(false);
    await expect(page.locator("#comparison")).toContainText("Codex");
    await expect(page.locator("#total")).toHaveText("80");
  }
  await dropMultipleLogs(page);
  await expect(page.locator("#status")).not.toContainText("cancelled");
  await page.locator("#file").setInputFiles("examples/claude-code.jsonl");
  await expect(page.locator("#total")).toHaveText("5");
  await expect(page.locator("#status")).toBeEmpty();
});

test("dropping multiple logs keeps the session and explains comparison", async ({page}) => {
  await open(page);
  await dropMultipleLogs(page);
  await expect(page.locator("#status")).toContainText("Drop one session file at a time");
  await expect(page.locator("#total")).toHaveText("80");
  await page.locator("#language").click();
  await expect(page.locator("#status")).toContainText("Comparer un fichier");
  await page.locator("#demo").click();
  await expect(page.locator("#status")).toBeEmpty();
});

test("the first keyboard action can skip to results on a narrow screen", async ({page}) => {
  await page.setViewportSize({width:320,height:680});
  await open(page);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button",{name:"Skip to loop results"})).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#search")).toBeFocused();
  await expect(page.locator("#loop-title")).toBeInViewport();
});

test("light-theme comparison label keeps dark text on a light hover background", async ({page}) => {
  await open(page);
  await page.locator("#theme").click();
  const label = page.locator(".compare label");
  await label.hover();
  await expect(label).toHaveCSS("background-color","rgb(238, 249, 227)");
  await expect(label).toHaveCSS("color","rgb(50, 99, 10)");
});

test("export controls wrap and stay reachable at 320 pixels in both languages", async ({page}) => {
  await page.setViewportSize({width:320,height:700});
  await open(page);
  for (let index = 0; index < 2; index++) {
    for (const selector of ["#save-json","#save-loops","#save","#baseline"]) {
      const bounds = await page.locator(selector).evaluate(element =>
        (element.id === "baseline" ? element.parentElement : element).getBoundingClientRect().toJSON());
      expect(bounds.x,selector).toBeGreaterThanOrEqual(0);
      expect(bounds.right,selector).toBeLessThanOrEqual(320);
      expect(bounds.width,selector).toBeGreaterThan(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await page.locator("#language").click();
  }
});

test("downloaded session and comparison JSON match aggregate and detailed CLI output offline", async ({page}) => {
  const {execFileSync} = require("node:child_process");
  const requests = await open(page,"looplens.html");
  const current = "examples/claude-code.jsonl";
  const baseline = "examples/gemini-cli.jsonl";
  await page.locator("#file").setInputFiles(current);
  await expect(page.locator("#total")).toHaveText("5");
  await page.locator("#search").fill("private filter");
  for (const comparing of [false,true]) {
    const args = ["cli.js","--json",current];
    if (comparing) {
      await page.locator("#baseline").setInputFiles(baseline);
      await expect(page.locator("#comparison")).toContainText("Gemini CLI");
      args.push(baseline,"--near");
      await page.locator("#near").check();
      await page.locator("#language").click();
    }
    for (const details of [true,false]) {
      const ready = page.waitForEvent("download");
      await page.locator(details ? "#save-loops" : "#save-json").click();
      const download = await ready;
      expect(download.suggestedFilename()).toBe(details ? "looplens-loops.json" : "looplens.json");
      const content = await readFile(await download.path(),"utf8");
      const command = details ? [...args,"--loops"] : args;
      expect(content).toBe(execFileSync(process.execPath,command,{encoding:"utf8"}));
    }
  }
  expect(requests).toEqual([]);
});

test("English and French switches preserve aggregate and detailed JSON bytes", async ({page}) => {
  await open(page);
  await page.locator("#baseline").setInputFiles("examples/gemini-cli.jsonl");
  await expect(page.locator("#comparison")).toContainText("Gemini CLI");
  async function reports() {
    const files = [];
    for (const [id,filename] of [["save-json","looplens.json"],["save-loops","looplens-loops.json"]]) {
      const ready = page.waitForEvent("download");
      await page.locator("#" + id).click();
      const download = await ready;
      expect(download.suggestedFilename()).toBe(filename);
      files.push(await readFile(await download.path(),"utf8"));
    }
    return files;
  }
  const english = await reports();
  await page.locator("#language").click();
  expect(await reports()).toEqual(english);
  await page.locator("#language").click();
  expect(await reports()).toEqual(english);
});

test("localization and JSON exports reuse the active comparison summaries", async ({page}) => {
  await open(page);
  await page.locator("#baseline").setInputFiles("examples/gemini-cli.jsonl");
  await expect(page.locator("#comparison")).toContainText("Gemini CLI");
  await page.evaluate(() => {
    window.summaryCalls = 0;
    const summarize = window.summarize;
    window.summarize = (...args) => {
      window.summaryCalls++;
      return summarize(...args);
    };
  });
  await page.locator("#language").click();
  const ready = page.waitForEvent("download");
  await page.locator("#save-json").click();
  await ready;
  expect(await page.evaluate(() => window.summaryCalls)).toBe(0);
});

test("token sorting ranks large repeated arguments first and keeps tied loops in order", async ({page}) => {
  await open(page);
  const rows = ["a","large".repeat(30),"b"].flatMap(path => {
    const row = JSON.stringify({role:"assistant",content:[{type:"tool_use",name:"read",input:{path}}]});
    return [row,row];
  });
  await upload(page,rows.join("\n"));
  await expect(page.locator("#total")).toHaveText("6");
  await page.locator("#sort").selectOption("tokens");
  await expect(page.locator("#list button")).toContainText(["Calls 3–4","Calls 1–2","Calls 5–6"]);
  await expect(page.locator("#list button small")).toHaveText(["~41 argument tokens","~3 argument tokens","~3 argument tokens"]);
  await page.locator("#language").click();
  await expect(page.locator("#sort option:checked")).toHaveText("Plus de jetons d’arguments");
  await expect(page.locator("#list button small").first()).toHaveText("~41 jetons d’arguments");
  await page.locator("#sort").selectOption("time");
  await expect(page.locator("#list button small").first()).toHaveText("durée indisponible");
});

test("file read failures keep local error details out of both languages", async ({page}) => {
  await open(page);
  await page.evaluate(() => {
    File.prototype.stream = () => new ReadableStream({
      start(controller) { controller.error(new Error("synthetic/private/path")); }
    });
  });
  await upload(page,"{}","#baseline");
  const status = page.locator("#status");
  await expect(status).toHaveText("Baseline import failed. Could not read the file. Select it again.");
  await page.locator("#language").click();
  await expect(status).toHaveText("Échec de l’import de la référence. Impossible de lire le fichier. Sélectionnez-le à nouveau.");
  await expect(page.locator("#total")).toHaveText("80");
});

test("detailed exports include hidden loops and baseline positions while zoomed", async ({page}) => {
  await open(page);
  const paths = ["first.txt","first.txt","second.txt","second.txt"];
  const rows = paths.map(path => JSON.stringify({role:"assistant",content:[{type:"tool_use",name:"read",input:{path}}]}));
  await upload(page,rows.join("\n"));
  await expect(page.locator("#count")).toHaveText("2");
  await upload(page,"\n" + rows.slice(0,2).join("\n"),"#baseline");
  await expect(page.locator("#comparison")).toContainText("Anthropic Messages");
  await page.locator("#search").fill("second.txt");
  await expect(page.locator("#list button")).toHaveCount(1);
  await page.locator("#zoom").click();
  await expect(page.locator("#zoom")).toHaveAttribute("aria-pressed","true");
  const ready = page.waitForEvent("download");
  await page.locator("#save-loops").click();
  const text = await readFile(await (await ready).path(),"utf8");
  expect(text).not.toContain(".txt");
  const {session,baseline} = JSON.parse(text);
  expect(session.loopDetails.map(loop => loop.firstLine)).toEqual([1,3]);
  expect(baseline.loopDetails.map(loop => loop.firstLine)).toEqual([2]);
});

test("Unicode-equivalent paths match in search but stay distinct during detection", async ({page}) => {
  await open(page);
  const path = "café/résumé.ts";
  const rows = [path,path,path.normalize("NFD"),path.normalize("NFD")].map(path =>
    JSON.stringify({role:"assistant",content:[{type:"tool_use",name:"read",input:{path}}]}));
  await upload(page,rows.join("\n"));
  await expect(page.locator("#count")).toHaveText("2");
  for (const query of [path,path.toUpperCase().normalize("NFD")]) {
    await page.locator("#search").fill(query);
    await expect(page.locator("#list button")).toHaveCount(2);
  }
});

test("minimum repeat filter excludes the first pass and resets with new imports", async ({page}) => {
  await page.setViewportSize({width:320,height:700});
  await open(page);
  const minimum = page.locator("#minimum");
  await minimum.selectOption("10");
  await expect(page.locator("#list button")).toHaveCount(1);
  await expect(page.locator("#detail")).not.toBeEmpty();
  await expect(page.locator("#repeats")).toHaveText("19");
  await page.locator("#language").click();
  await expect(minimum).toHaveAccessibleName("Minimum d’appels répétés");
  await expect(minimum).toHaveValue("10");
  await expect(page.locator("#minimum option:checked")).toHaveText("10 appels répétés ou plus");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.locator("#clear-filters").click();
  await expect(minimum).toHaveValue("1");
  await minimum.selectOption("5");
  await page.locator("#file").setInputFiles("examples/codex.jsonl");
  await expect(page.locator("#total")).toHaveText("3");
  await expect(minimum).toHaveValue("1");
  await minimum.selectOption("2");
  await expect(page.locator("#list button")).toHaveCount(1);
  await minimum.selectOption("5");
  await expect(page.locator("#list button")).toHaveCount(0);
});

test("Ctrl+Home and Ctrl+End focus the first and last filtered loop across pages", async ({page}) => {
  await open(page);
  const rows = Array.from({length:211},(_,i) => {
    const path = (i % 2 ? "odd" : "even") + i;
    const row = JSON.stringify({role:"assistant",content:[{type:"tool_use",name:"Read",input:{path}}]});
    return [row,row];
  });
  await upload(page,rows.flat().join("\n"));
  await expect(page.locator("#count")).toHaveText("211");
  await page.locator("#search").fill("even");
  await page.locator("#language").click();
  await expect(page.locator("#loop-keys")).toContainText("Ctrl+Fin");
  await page.locator("#list button").first().press("Control+End");
  await expect(page.locator("#list button").last()).toBeFocused();
  await expect(page.locator("#detail")).toContainText("even210");
  await page.keyboard.press("Control+Home");
  await expect(page.locator("#list button").first()).toBeFocused();
  await expect(page.locator("#detail")).toContainText("even0");
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Control+/");
  const search = page.locator("#search");
  await expect(search).toBeFocused();
  await search.dispatchEvent("keydown",{key:"Enter",isComposing:true});
  await expect(search).toBeFocused();
  await search.press("Enter");
  await expect(page.locator("#list button").last()).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#detail")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("#list button").last()).toBeFocused();
  await expect(page.locator("#detail")).toContainText("even210");
  await page.keyboard.press("Control+/");
  await search.fill("absent");
  await search.press("Enter");
  await expect(search).toBeFocused();
  await search.fill("odd");
  await expect(search).toBeFocused();
  await expect(page.locator("#detail")).toContainText("odd1");
  await expect(page.locator("#previous")).toBeDisabled();
  await page.locator("#list button").first().press("ArrowDown");
  await expect(page.locator("#list button").nth(1)).toBeFocused();
  await expect(page.locator("#detail")).toContainText("odd3");
});

test("equal costs retain source order across pages and never reorder the JSON report", async ({page}) => {
  await open(page);
  const rows = Array.from({length:105},(_,i) => {
    const path = String(i).padStart(3,"0");
    const row = JSON.stringify({role:"assistant",timestamp:"2026-01-01T00:00:00Z",
      content:[{type:"tool_use",name:"read",input:{path}}]});
    return [row,row];
  });
  await upload(page,rows.flat().join("\n"));
  await expect(page.locator("#count")).toHaveText("105");
  await page.locator("#next").click();
  for (const mode of ["time","tokens","repeats","position"]) {
    await page.locator("#sort").selectOption(mode);
    await expect(page.locator("#list button")).toContainText([
      "201–202","203–204","205–206","207–208","209–210"
    ]);
  }
  const ready = page.waitForEvent("download");
  await page.locator("#save-loops").click();
  const {session} = JSON.parse(await readFile(await (await ready).path(),"utf8"));
  expect(session.loopDetails.map(loop => loop.firstLine)).toEqual(Array.from({length:105},(_,i) => 2*i+1));
});

test("shell search accepts literal commands and their JSON previews", async ({page}) => {
  await open(page);
  const commands = ['npm test -- "test suite"', "node scripts\\check.js"];
  const row = JSON.stringify({object:"response",output:[{type:"shell_call",action:{commands}}]});
  await upload(page,row + "\n" + row);
  await expect(page.locator("#total")).toHaveText("2");
  await page.locator("#category").selectOption("Run");
  const search = page.locator("#search");
  const results = page.locator("#list button");
  for (const command of commands) {
    await search.fill(command.toUpperCase());
    await expect(results).toHaveCount(1);
    await search.fill(JSON.stringify(command));
    await expect(results).toHaveCount(1);
  }
  await search.fill("node scripts/check.js");
  await expect(results).toHaveCount(0);
});

test("local shell tools remain Run actions even inside a read-named namespace", async ({page}) => {
  await open(page);
  const row = JSON.stringify({object:"response",output:[
    {type:"function_call",namespace:"reader",name:"local_shell",arguments:"{}"},
    {type:"local_shell_call",action:{type:"exec",command:["echo","example"]}}
  ]});
  await upload(page,row + "\n" + row);
  await expect(page.locator("#legend")).toContainText("Run 4");
  await page.locator("#category").selectOption("Read");
  await expect(page.locator("#list button")).toHaveCount(0);
  await page.locator("#category").selectOption("Run");
  await expect(page.locator("#list button")).toHaveCount(1);
});

test("expanded retry details and searches stay out of all downloads", async ({page}) => {
  await open(page);
  const rows = ["initial","private retry description"].map(description => JSON.stringify({
    role:"assistant",content:[{type:"tool_use",name:"read",input:{path:"private.txt",description}}]
  }));
  await upload(page,rows.join("\n"));
  await expect(page.locator("#total")).toHaveText("2");
  await page.locator("#near").check();
  async function downloads() {
    const files = [];
    for (const id of ["save","save-json","save-loops"]) {
      const ready = page.waitForEvent("download");
      await page.locator("#" + id).click();
      const data = await readFile(await (await ready).path());
      expect(data.includes("private")).toBe(false);
      files.push(data);
    }
    return files;
  }
  const before = await downloads();
  await page.locator("#search").fill("private retry");
  await page.locator("#detail summary").click();
  await expect(page.locator("#detail details p").last()).toBeVisible();
  const after = await downloads();
  expect(after.every((data,i) => data.equals(before[i]))).toBe(true);
});

test("clearing a baseline dismisses only baseline errors", async ({page}) => {
  await open(page);
  const status = page.locator("#status");
  for (const target of ["#baseline","#file"]) {
    await page.locator("#baseline").setInputFiles("examples/codex.jsonl");
    await expect(page.locator("#comparison")).toContainText("Codex");
    await upload(page,"{}",target);
    await expect(status).toContainText("No supported");
    await expect(page.locator("#comparison")).toContainText("Codex");
    await page.locator("#clear").click();
    if (target === "#baseline") await expect(status).toBeEmpty();
    else await expect(status).toContainText("Previous session still displayed.");
  }
});

test("selecting the same file after a transient read failure retries the import", async ({page}) => {
  await open(page);
  await page.evaluate(() => {
    const stream = File.prototype.stream;
    File.prototype.stream = function () {
      File.prototype.stream = stream;
      throw new Error("temporary read failure");
    };
  });
  const file = page.locator("#file");
  await file.setInputFiles("examples/codex.jsonl");
  await expect(page.locator("#status")).toContainText("Could not read the file");
  await expect(file).toHaveValue("");
  await file.setInputFiles("examples/codex.jsonl");
  await expect(page.locator("#name")).toHaveText("Codex");
  await expect(page.locator("#status")).toBeEmpty();
  await expect(page.locator("#total")).toHaveText("3");
});

test("keyboard help stays available with one or zero matching loops", async ({page}) => {
  await open(page);
  await page.locator("#file").setInputFiles("examples/codex.jsonl");
  const results = page.locator("#list button");
  await expect(results).toHaveCount(1);
  const summary = page.locator("#shortcuts summary");
  await expect(summary).toBeVisible();
  await summary.press("Enter");
  await summary.press("Control+/");
  const search = page.locator("#search");
  await expect(search).toBeFocused();
  await search.fill("no such command");
  await expect(results).toHaveCount(0);
  await expect(page.locator("#shortcuts p").first()).toBeVisible();
  await page.locator("#language").click();
  await expect(summary).toHaveText("Raccourcis clavier");
  await summary.press("Control+/");
  await search.press("Escape");
  await expect(results).toHaveCount(1);
  await search.press("Enter");
  await expect(results.first()).toBeFocused();
});

test("search shortcuts preserve active filters and respect focused controls", async ({page}) => {
  await open(page);
  const search = page.locator("#search");
  await page.locator("#category").selectOption("Run");
  await page.locator("#minimum").selectOption("2");
  await page.locator("#minimum").press("Control+/");
  await expect(page.locator("#minimum")).toBeFocused();
  await page.locator("#list button").first().press("Control+/");
  await expect(search).toBeFocused();
  await search.fill("missing term");
  await expect(page.locator("#list button")).toHaveCount(0);
  await search.press("Escape");
  await expect(search).toHaveValue("");
  await expect(search).toBeFocused();
  await expect(page.locator("#category")).toHaveValue("Run");
  await expect(page.locator("#minimum")).toHaveValue("2");
  await expect(page.locator("#list button")).toHaveCount(3);
});

test("the shell sample keeps a quoted search across matching modes", async ({page}) => {
  await open(page);
  await page.locator("#file").setInputFiles("examples/openai-shell.jsonl");
  await expect(page.locator("#total")).toHaveText("3");
  const search = page.locator("#search");
  const query = 'npm test -- "router tests"';
  await search.fill(query);
  await expect(page.locator("#list button")).toHaveCount(1);
  await expect(page.locator("#repeats")).toHaveText("1");
  await page.locator("#near").check();
  await expect(search).toHaveValue(query);
  await expect(page.locator("#repeats")).toHaveText("2");
  await expect(page.locator("#detail details")).toContainText('"timeout_ms":3000');
});

test("the downloadable near-match sample exposes the changed timeout in French", async ({page}) => {
  await open(page);
  await page.locator("#file").setInputFiles("examples/near-match.jsonl");
  await expect(page.locator("#total")).toHaveText("2");
  await expect(page.locator("#repeats")).toHaveText("0");
  await page.locator("#language").click();
  await page.getByLabel("Inclure les appels similaires").check();
  await expect(page.locator("#repeats")).toHaveText("1");
  await page.locator("#search").fill("5000");
  await expect(page.locator("#list button")).toHaveCount(1);
  await page.locator("#detail").getByText("Arguments modifiés · 1",{exact:true}).click();
  await expect(page.locator("#detail details p")).toHaveText(['#1 · Ligne 1  {"timeout":1000}','#2 · Ligne 3  {"timeout":5000}']);
});

test("the portable viewer and CLI count replayed Responses calls once", async ({page},testInfo) => {
  const {execFileSync} = require("node:child_process");
  const portable = testInfo.outputPath("viewer.html");
  await copyFile("looplens.html",portable);
  const requests = await open(page,portable);
  const sample = "examples/openai-responses.jsonl";
  await page.locator("#file").setInputFiles(sample);
  await expect(page.locator("#total")).toHaveText("3");
  await expect(page.locator("#repeats")).toHaveText("2");
  const ready = page.waitForEvent("download");
  await page.locator("#save-loops").click();
  const report = await readFile(await (await ready).path(),"utf8");
  expect(report).toBe(execFileSync(process.execPath,["cli.js","--loops",sample],{encoding:"utf8"}));
  expect(JSON.parse(report).session.diagnostics).toEqual({lines:4,blankLines:0,duplicateCalls:3,firstDuplicateLine:4,firstDuplicateOriginalLine:1,firstDuplicateOriginalCall:1,timestampedCalls:0,malformedLines:[]});
  expect(JSON.parse(report).session.loopDetails).toEqual([
    expect.objectContaining({firstLine:1,lastLine:3,passes:3})
  ]);
  expect(requests).toEqual([]);
});

test("narrow comparisons show both import warnings and unavailable duration", async ({page}) => {
  await page.setViewportSize({width:320,height:700});
  await open(page);
  const row = JSON.stringify({role:"assistant",content:[{type:"tool_use",name:"Read",input:{}}]});
  await upload(page,["{",row,row].join("\n"));
  await expect(page.locator("#repeats")).toHaveText("1");
  await upload(page,[row,"{"].join("\n"),"#baseline");
  await expect(page.locator("#status")).toContainText("Skipped malformed lines: 1 (first at line 1)");
  await expect(page.locator("#status")).toContainText("Skipped baseline lines: 1 (first at line 2)");
  await expect(page.locator("#comparison")).toContainText("time unavailable");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.locator("#language").click();
  await expect(page.locator("#status")).toContainText("Lignes invalides ignorées");
  await expect(page.locator("#status")).toContainText("Lignes de référence ignorées");
  await expect(page.locator("#comparison")).toContainText("durée indisponible");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("steps per pass filter separates retries from multi-step sequences", async ({page}) => {
  await page.setViewportSize({width:320,height:700});
  await open(page);
  const steps = page.locator("#steps");
  await steps.selectOption("single");
  await expect(page.locator("#list button")).toHaveCount(1);
  await expect(page.locator("#detail")).toContainText("git status");
  await steps.selectOption("multiple");
  await expect(page.locator("#list button")).toHaveCount(2);
  await page.locator("#language").click();
  await page.locator("#near").check();
  await expect(steps).toHaveAccessibleName("Étapes par passage");
  await expect(steps).toHaveValue("multiple");
  await expect(page.locator("#steps option:checked")).toHaveText("Plusieurs étapes");
  await expect(page.locator("#repeats")).toHaveText("19");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.locator("#clear-filters").click();
  await expect(steps).toHaveValue("");
  await steps.selectOption("multiple");
  await page.locator("#file").setInputFiles("examples/codex.jsonl");
  await expect(page.locator("#total")).toHaveText("3");
  await expect(steps).toHaveValue("");
  await expect(page.locator("#list button")).toHaveCount(1);
});

test("pass and width sorts keep selection and break ties in session order", async ({page}) => {
  await open(page);
  const calls = ["a","b","a","b","c","c","c","c","d","d","e","f","g","e","f","g"];
  await upload(page,calls.map(path => JSON.stringify({
    role:"assistant",content:[{type:"tool_use",name:"Read",input:{path}}]
  })).join("\n"));
  await expect(page.locator("#count")).toHaveText("4");
  const sort = page.locator("#sort");
  const buttons = page.locator("#list button");
  await sort.selectOption("passes");
  await expect(buttons).toHaveText(["Calls 5–84×","Calls 1–42×","Calls 9–102×","Calls 11–162×"]);
  await expect(buttons.nth(1)).toHaveAttribute("aria-pressed","true");
  await buttons.first().click();
  await sort.selectOption("width");
  await expect(buttons).toHaveText(["Calls 11–162×","Calls 1–42×","Calls 5–84×","Calls 9–102×"]);
  await expect(buttons.nth(2)).toHaveAttribute("aria-pressed","true");
  await page.locator("#language").click();
  await expect(page.locator("#sort option:checked")).toHaveText("Plus d’étapes par passage");
  await expect(buttons.nth(2)).toHaveAttribute("aria-pressed","true");
});

test("mixed session details identify only the selected loop sources", async ({page}) => {
  await open(page);
  const read = {type:"assistant",message:{content:[{type:"tool_use",name:"Read",input:{}}]}};
  const run = {type:"response_item",payload:{type:"function_call",name:"run",arguments:"{}"}};
  await upload(page,[read,run,read,run,{role:"user",content:"again"},run,run].map(row => JSON.stringify(row)).join("\n"));
  await expect(page.locator("#note")).toContainText("Lines 1–4 · Claude Code + Codex");
  await page.locator("#list button").last().click();
  await expect(page.locator("#note")).toContainText("Lines 6–7 · Codex");
  await expect(page.locator("#note")).not.toContainText("Claude Code");
});

test("changed-only filter preserves exact retries in totals and clears outside near mode", async ({page}) => {
  await open(page);
  const row = (path,timeout) => JSON.stringify({
    role:"assistant",content:[{type:"tool_use",name:"Read",input:{path,timeout}}]
  });
  await upload(page,[row("a",1),row("a",1),row("b",2),row("b",3)].join("\n"));
  const filter = page.locator("#changes-only");
  const near = page.locator("#near");
  await expect(page.locator("#total")).toHaveText("4");
  await expect(filter).toBeHidden();
  await near.check();
  await filter.check();
  await expect(page.locator("#list button")).toHaveCount(1);
  await expect(page.locator("#note")).toContainText("Lines 3–4");
  await expect(page.locator("#count")).toHaveText("2");
  await page.locator("#language").click();
  await expect(filter).toHaveAccessibleName("Arguments modifiés uniquement");
  await expect(filter).toBeChecked();
  await page.locator("#clear-filters").click();
  await expect(filter).not.toBeChecked();
  await expect(page.locator("#list button")).toHaveCount(2);
  await filter.check();
  await near.uncheck();
  await expect(filter).toBeHidden();
  await expect(page.locator("#list button")).toHaveCount(1);
  await near.check();
  await expect(filter).not.toBeChecked();
});

test("import details explain replays and clear counts with the loaded files", async ({page}) => {
  await page.setViewportSize({width:320,height:700});
  await open(page);
  const details = page.locator("#diagnostics");
  await expect(details).toBeHidden();
  await page.locator("#file").setInputFiles("examples/openai-responses.jsonl");
  await details.locator("summary").click();
  await expect(details).toContainText("Session · Input lines: 4 · Blank lines: 0 · Duplicate calls skipped: 3");
  await expect(details).toContainText("First duplicate at line 4 (original at line 1, call 1)");
  await expect(details).toContainText("Calls with timestamps: 0 / 3");
  await page.locator("#baseline").setInputFiles("examples/multi-step.jsonl");
  await expect(details).toContainText("Baseline · Input lines: 8");
  await page.locator("#language").click();
  await expect(details.locator("summary")).toHaveText("Détails de l’importation");
  await expect(details).toContainText("Appels en double ignorés : 3");
  await expect(details).toContainText("Premier doublon à la ligne 4 (original à la ligne 1, appel 1)");
  await expect(page.getByRole("button",{name:"Retrouver l’appel initial du premier doublon"})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.locator("#clear").click();
  await expect(page.locator("#baseline-input")).toBeEmpty();
  await page.locator("#reset").click();
  await expect(details).toBeHidden();
  await expect(page.locator("#session-input")).toBeEmpty();
});

test("language fragments preserve an open MCP replay lookup through history navigation", async ({page}) => {
  await page.setViewportSize({width:320,height:740});
  await open(page,"looplens.html");
  await checkMcpReplay(page,"examples/openai-mcp.jsonl");
});

test("a baseline replay never supplies a jump target for the current session", async ({page}) => {
  await open(page,"looplens.html");
  await page.locator("#baseline").setInputFiles("examples/openai-responses.jsonl");
  await page.locator("#diagnostics summary").click();
  const baseline = page.locator("#baseline-input");
  const jump = page.locator("#find-original");
  await expect(baseline).toContainText("First duplicate at line 4");
  await expect(jump).toBeHidden();
  await page.locator("#file").setInputFiles("examples/openai-responses.jsonl");
  await expect(jump).toBeVisible();
  await page.locator("#file").setInputFiles("examples/openai-shell.jsonl");
  await expect(page.locator("#session-input")).toContainText("Duplicate calls skipped: 0");
  await expect(baseline).toContainText("First duplicate at line 4");
  await expect(jump).toBeHidden();
  await page.locator("#near").check();
  await expect(page.locator("#repeats")).toHaveText("2");
  await expect(jump).toBeHidden();
});

test("download scope follows simultaneous zoom and filters across loop changes", async ({page}) => {
  await page.setViewportSize({width:320,height:740});
  await open(page);
  await page.locator("#minimum").selectOption("2");
  await page.locator("#zoom").press("Space");
  await page.locator("#list button").first().press("ArrowDown");
  await expect(page.locator("#range")).toHaveText("Zoomed · calls 49–52");
  for (const id of ["#save-json","#save-loops","#save"]) {
    await expect(page.locator(id)).toHaveAccessibleDescription(/hidden by zoom or filters/);
  }
  await page.locator("#language").click();
  const scope = page.locator("#export-scope");
  await expect(scope).toContainText("masqués par le zoom ou les filtres");
  expect(await page.locator("html").evaluate(root => root.scrollWidth)).toBe(320);
  await page.locator("#zoom").press("Space");
  await expect(scope).toContainText("masqués par les filtres");
  await page.locator("#clear-filters").click();
  await expect(scope).toBeHidden();
});

test("filtered exports explain full session coverage on all download buttons", async ({page}) => {
  await page.setViewportSize({width:320,height:740});
  await open(page);
  const scope = page.locator("#export-scope");
  const english = "Downloads cover the entire session, including results hidden by filters.";
  const french = "Les téléchargements couvrent toute la session, y compris les résultats masqués par les filtres.";
  await expect(scope).toBeHidden();
  await page.locator("#search").fill("no such command");
  await expect(scope).toBeVisible();
  await expect(scope).toHaveText(english);
  for (const id of ["#save-json","#save-loops","#save"]) {
    await expect(page.locator(id)).toHaveAccessibleDescription("Exact matches only " + english);
  }
  await page.locator("#language").click();
  await expect(scope).toHaveText(french);
  await page.locator("#baseline").setInputFiles("examples/codex.jsonl");
  await expect(page.locator("#save-json")).toHaveAccessibleDescription(
    "Correspondances exactes uniquement Référence · Codex · Appels d’outils: 3 " + french);
  expect(await page.locator("html").evaluate(root => root.scrollWidth)).toBe(320);
  await page.locator("#clear-filters").click();
  await expect(scope).toBeHidden();
  await expect(page.locator("#save-json")).toHaveAccessibleDescription(
    "Correspondances exactes uniquement Référence · Codex · Appels d’outils: 3");
  await page.locator("#minimum").selectOption("2");
  await expect(scope).toBeVisible();
});

test("Open JSONL describes the displayed session after a rejected import and retry", async ({page}) => {
  await open(page);
  const chooser = page.locator("#file");
  await expect(chooser).toHaveAccessibleDescription(/^Demo · .+ Tool calls 80$/);
  await chooser.setInputFiles("examples/codex.jsonl");
  await expect(chooser).toHaveAccessibleDescription("Codex Tool calls 3");
  await upload(page,"{\nnull");
  await expect(page.locator("#failed-summary")).toBeVisible();
  await page.locator("#failed-summary").press("Escape");
  await expect(chooser).toBeFocused();
  await expect(chooser).toHaveAccessibleDescription(/Previous session still displayed\. Codex Tool calls 3$/);
  await expect(page.locator("#baseline")).toHaveAccessibleDescription("");
  await page.locator("#language").click();
  await expect(chooser).toHaveAccessibleDescription(/La session précédente reste affichée\. Codex Appels d’outils 3$/);
  await chooser.setInputFiles("examples/claude-code.jsonl");
  await expect(chooser).toHaveAccessibleDescription("Claude Code Appels d’outils 5");
  await page.locator("#reset").press("Enter");
  await expect(chooser).toHaveAccessibleDescription(/^Démo · .+ Appels d’outils 80$/);
});

test("a failed comparison describes only the affected chooser even with identical inputs", async ({page}) => {
  await open(page);
  const session = page.locator("#file");
  const baseline = page.locator("#baseline");
  const sample = "examples/codex.jsonl";
  await session.setInputFiles(sample);
  await expect(session).toHaveAccessibleDescription("Codex Tool calls 3");
  await baseline.setInputFiles(sample);
  const description = "Baseline · Codex · Tool calls: 3";
  await expect(baseline).toHaveAccessibleDescription(description);
  await upload(page,"{","#baseline");
  await expect(baseline).toHaveAccessibleDescription(/Baseline import failed\..*Line 1 · Invalid JSON line/);
  await expect(session).toHaveAccessibleDescription("Codex Tool calls 3");
  await baseline.setInputFiles(sample);
  await expect(page.locator("#status")).toBeEmpty();
  await expect(baseline).toHaveAccessibleDescription(description);
});

test("comparison controls describe the active baseline until keyboard clearing", async ({page}) => {
  await open(page);
  const chooser = page.locator("#baseline");
  const clear = page.locator("#clear");
  async function checkBaseline(description, chooserDescription = description) {
    await expect(chooser).toHaveAccessibleDescription(chooserDescription);
    await expect(clear).toHaveAccessibleDescription(description);
  }
  await expect(chooser).toHaveAccessibleDescription("");
  await chooser.setInputFiles("examples/codex.jsonl");
  await expect(clear).toBeVisible();
  await checkBaseline("Baseline · Codex · Tool calls: 3");
  await upload(page,"{\nnull","#baseline");
  await expect(page.locator("#failed-summary")).toBeVisible();
  await checkBaseline("Baseline · Codex · Tool calls: 3", /previous baseline\. Baseline · Codex · Tool calls: 3$/);
  await page.locator("#language").click();
  await checkBaseline("Référence · Codex · Appels d’outils: 3", /référence précédente\. Référence · Codex · Appels d’outils: 3$/);
  await chooser.setInputFiles("examples/claude-code.jsonl");
  await checkBaseline("Référence · Claude Code · Appels d’outils: 5");
  await clear.press("Enter");
  await expect(chooser).toBeFocused();
  await expect(chooser).toHaveAccessibleDescription("");
  await expect(clear).toBeHidden();
});

test("export descriptions follow mode, language and comparison scope", async ({page}) => {
  await open(page);
  async function checkDescriptions(mode, baseline = "") {
    await expect(page.locator("#save")).toHaveAccessibleDescription(mode);
    for (const id of ["#save-json","#save-loops"]) {
      await expect(page.locator(id)).toHaveAccessibleDescription(mode + baseline);
    }
  }
  await checkDescriptions("Exact matches only");
  await page.locator("#baseline").setInputFiles("examples/codex.jsonl");
  await checkDescriptions("Exact matches only", " Baseline · Codex · Tool calls: 3");
  await page.locator("#near").check();
  await checkDescriptions("Includes near matches", " Baseline · Codex · Tool calls: 3");
  await page.locator("#language").click();
  await checkDescriptions("Correspondances approximatives incluses", " Référence · Codex · Appels d’outils: 3");
  await page.locator("#clear").click();
  await checkDescriptions("Correspondances approximatives incluses");
  await page.locator("#near").uncheck();
  await checkDescriptions("Correspondances exactes uniquement");
});

test("failed or cancelled baseline replacements preserve the last successful diagnostics", async ({page}) => {
  await open(page);
  const input = page.locator("#baseline");
  const details = page.locator("#baseline-input");
  await input.setInputFiles("examples/openai-responses.jsonl");
  await page.locator("#diagnostics summary").click();
  await expect(details).toContainText("Duplicate calls skipped: 3");
  await expect(page.locator("#comparison")).toContainText(/Timed repeats .* 0 \/ 2/);
  await expect(page.locator("#session-input")).toBeEmpty();
  await upload(page,"{","#baseline");
  await expect(page.locator("#status")).toContainText("Baseline import failed");
  await expect(page.locator("#status")).toContainText("Comparison still uses the previous baseline.");
  await page.locator("#language").click();
  await expect(page.locator("#status")).toContainText("La comparaison utilise toujours la référence précédente.");
  await page.locator("#language").click();
  await expect(details).toContainText("Input lines: 4");
  await expect(page.locator("#comparison")).toContainText(/Timed repeats .* 0 \/ 2/);
  await page.evaluate(() => {
    window.load({size:20,stream:() => new ReadableStream()},true);
  });
  await page.locator("#cancel").click();
  await expect(details).toContainText("Duplicate calls skipped: 3");
  await expect(page.locator("#comparison")).toContainText(/Timed repeats .* 0 \/ 2/);
  await input.setInputFiles("examples/multi-step.jsonl");
  await expect(details).toContainText("Input lines: 8");
  await expect(page.locator("#status")).not.toContainText("previous baseline");
  await expect(details).toContainText("Duplicate calls skipped: 0");
  await expect(details).not.toContainText("First duplicate at line");
  await page.locator("#clear").click();
  await expect(page.locator("#diagnostics")).toBeHidden();
  await expect(details).toBeEmpty();
});

test("clearing a failed baseline removes comparison exports and preserves session totals", async ({page}) => {
  await open(page);
  await page.locator("#file").setInputFiles("examples/claude-code.jsonl");
  await expect(page.locator("#total")).toHaveText("5");
  await page.locator("#baseline").setInputFiles("examples/gemini-cli.jsonl");
  await expect(page.locator("#comparison")).toContainText("Gemini CLI");
  await upload(page,"{","#baseline");
  await expect(page.locator("#status")).toContainText("Baseline import failed");
  await page.locator("#clear").click();
  await expect(page.locator("#comparison")).toBeEmpty();
  await expect(page.locator("#status")).not.toContainText("Baseline import failed");
  for (const [button,filename] of [["save-json","looplens.json"],["save-loops","looplens-loops.json"]]) {
    const ready = page.waitForEvent("download");
    await page.locator("#" + button).click();
    const download = await ready;
    expect(download.suggestedFilename()).toBe(filename);
    const result = JSON.parse(await readFile(await download.path(),"utf8"));
    expect(result.baseline).toBeUndefined();
    expect(result.session.calls).toBe(5);
    expect(result.session.repeats).toBe(2);
  }
  await expect(page.locator("#total")).toHaveText("5");
});

test("selected loop explains unavailable timing in both languages", async ({page}) => {
  await open(page);
  const rows = ["2026-01-01T00:00:02Z","2026-01-01T00:00:01Z","2026-01-01T00:00:03Z",null].map(timestamp =>
    JSON.stringify({role:"assistant",timestamp,content:[{type:"tool_use",name:"Read",input:{}}]}));
  await upload(page,"\n" + rows.join("\n"));
  const estimate = page.locator("#loop-estimate");
  await expect(estimate).toContainText("time unavailable (missing timestamps, reversed timestamps) · Timed intervals: 1 / 3 · First untimed repeat at line 3");
  await page.locator("#language").click();
  await expect(estimate).toContainText("durée indisponible (horodatages manquants, horodatages inversés) · Intervalles mesurés : 1 / 3 · Première répétition non chronométrée à la ligne 3");
});

test("multi-step details identify physical lines for the first pass", async ({page}) => {
  await open(page);
  const lines = page.locator("#detail .step-line");
  await expect(lines).toHaveCount(0);
  await page.locator("#file").setInputFiles("examples/multi-step.jsonl");
  await expect(lines).toHaveText(["Line 1","Line 3"]);
  await page.locator("#language").click();
  await expect(lines).toHaveText(["Ligne 1","Ligne 3"]);
});

test("source lookup follows filtered results across pages and keeps the chosen sort", async ({page}) => {
  await open(page);
  const input = page.locator("#source-line");
  await expect(input).toBeHidden();
  const rows = Array.from({length:105}, (_,i) => {
    const row = JSON.stringify({role:"assistant",content:[{type:"tool_use",name:"Read",input:{path:"item-" + i}}]});
    return [row,row];
  });
  rows[0].push(rows[0][0]);
  await upload(page,rows.flat().join("\n"));
  // A new session resets the sort when its asynchronous import finishes.
  await expect(page.locator("#total")).toHaveText("211");
  await page.locator("#sort").selectOption("passes");
  await input.fill("211");
  await input.press("Enter");
  const selected = page.locator("#list button[aria-pressed=true]");
  await expect(selected).toBeFocused();
  await expect(selected).toHaveAttribute("aria-description","Lines 210–211");
  await expect(page.locator("#previous")).toBeEnabled();
  await expect(page.locator("#sort")).toHaveValue("passes");
  await page.locator("#search").fill("item-0");
  await page.locator("#language").click();
  await input.press("Enter");
  await expect(input).toBeFocused();
  await expect(page.locator("#line-feedback")).toHaveText("Une boucle couvre la ligne 211. Modifiez les filtres pour l’afficher.");
  await input.fill("2.5");
  await input.press("Enter");
  await expect(page.locator("#line-feedback")).toHaveText("Saisissez un numéro de ligne entier positif.");
  await page.locator("#reset").click();
  await expect(input).toBeHidden();
  await expect(input).toHaveValue("");
});

test("source lookup distinguishes lines beyond the file from lines outside any loop", async ({page}) => {
  await open(page);
  await page.locator("#file").setInputFiles("examples/malformed-recovery.jsonl");
  const input = page.getByLabel("Source line");
  const status = page.locator("#line-feedback");
  await input.fill("6");
  await input.press("Enter");
  await expect(status).toHaveText("That line is outside this file.");
  await input.fill("2");
  await input.press("Enter");
  await expect(status).toHaveText("Skipped malformed line — Invalid JSON line");
  await expect(input).toBeFocused();
  await input.fill("3");
  await input.press("Enter");
  await expect(status).toHaveText("No loop spans that line.");
  await expect(input).toBeFocused();
  await input.fill("4");
  await input.press("Enter");
  await expect(status).toBeEmpty();
  await expect(page.locator("#list button[aria-pressed=true]")).toBeFocused();
});

test("source lookup explains the error limit only beyond the retained lines when errors overflow", async ({page}) => {
  await page.setViewportSize({width:320,height:740});
  await open(page);
  const sample = await readFile("examples/malformed-recovery.jsonl","utf8");
  const input = page.locator("#source-line");
  const feedback = page.locator("#line-feedback");
  async function lookup(line) {
    await input.fill(String(line));
    await input.press("Enter");
  }
  await upload(page,"\n" + "null\n".repeat(20) + sample);
  await expect(page.locator("#status")).toContainText("Skipped malformed lines: 21 ");
  await lookup(1);
  await expect(feedback).toHaveText("No loop spans that line.");
  await lookup(21);
  await expect(feedback).toContainText("Invalid event or tool fields");
  await lookup(23);
  await expect(feedback).toHaveText("No loop spans that line. Only the first 20 errors have saved reasons. Fix earlier errors and reopen the file to check later lines.");
  await page.locator("#language").click();
  await expect(feedback).toContainText("20 premières erreurs");
  expect(await page.locator("html").evaluate(root => root.scrollWidth)).toBe(320);
  await page.locator("#language").click();
  await upload(page,"null\n".repeat(19) + sample);
  await expect(page.locator("#status")).toContainText("Skipped malformed lines: 20 ");
  await lookup(22);
  await expect(feedback).toHaveText("No loop spans that line.");
});

test("baseline error lookup translates independently and clears on replacement or reset", async ({page}) => {
  await page.setViewportSize({width:320,height:740});
  await open(page);
  const sample = await readFile("examples/malformed-recovery.jsonl","utf8");
  await upload(page,sample);
  const source = page.locator("#source-line");
  await source.fill("2");
  await source.press("Enter");
  await upload(page,"private text\nnull\n" + sample,"#baseline");
  await page.locator("#diagnostics summary").press("Enter");
  const line = page.getByLabel("Skipped baseline line");
  const reason = page.locator("#baseline-reason");
  await expect(line.locator("option")).toHaveText(["1","2","4"]);
  await expect(reason).toHaveText("Invalid JSON line");
  await expect(line).toHaveAccessibleDescription("Invalid JSON line");
  await line.press("ArrowDown");
  await expect(line).toBeFocused();
  await expect(line).toHaveAccessibleDescription("Invalid event or tool fields");
  await expect(reason).toHaveText("Invalid event or tool fields");
  await page.locator("#language").click();
  await expect(page.getByLabel("Ligne ignorée de la référence")).toHaveValue("2");
  await expect(page.getByLabel("Ligne ignorée de la référence")).toHaveAccessibleDescription("Champs d’événement ou d’outil invalides");
  await expect(reason).toHaveText("Champs d’événement ou d’outil invalides");
  await expect(page.locator("#line-feedback")).toContainText("Ligne JSON invalide");
  await expect(page.locator("#diagnostics")).not.toContainText("private text");
  expect(await page.locator("html").evaluate(root => root.scrollWidth)).toBe(320);
  await upload(page,sample,"#baseline");
  await expect(reason).toBeEmpty();
  await expect(page.locator("#baseline-lookup")).toBeHidden();
  for (const action of ["#clear","#reset"]) {
    await upload(page,"null\n" + sample,"#baseline");
    await expect(reason).toBeVisible();
    await page.locator(action).click();
    await expect(page.locator("#baseline-line option")).toHaveCount(0);
    await expect(reason).toBeEmpty();
  }
});

test("Import details explains a selected skipped session line without retyping it", async ({page}) => {
  await page.setViewportSize({width:320,height:740});
  await open(page);
  const sample = await readFile("examples/malformed-recovery.jsonl","utf8");
  await upload(page,sample.replace("\n\n","\nnull\n"));
  const summary = page.locator("#diagnostics summary");
  await expect(summary).toBeVisible();
  await summary.press("Enter");
  const skipped = page.getByLabel("Skipped session line");
  await expect(skipped).toBeVisible();
  await expect(skipped.locator("option")).toHaveText(["2","3"]);
  await expect(skipped).toHaveAccessibleDescription("Invalid JSON line");
  const action = page.locator("#explain-line");
  await expect(action).toHaveAccessibleDescription("Line 2 Invalid JSON line");
  await skipped.press("ArrowDown");
  await expect(skipped).toBeFocused();
  await expect(skipped).toHaveAccessibleDescription("Invalid event or tool fields");
  await expect(action).toHaveAccessibleDescription("Line 3 Invalid event or tool fields");
  await expect(page.locator("#source-line")).toHaveValue("");
  await page.locator("#lookup-unit").selectOption("call");
  await page.locator("#language").click();
  await upload(page,"null\n" + sample,"#baseline");
  const translated = page.getByLabel("Ligne ignorée de la session");
  await expect(translated).toHaveValue("3");
  await expect(translated).toHaveAccessibleDescription("Champs d’événement ou d’outil invalides");
  await translated.press("Tab");
  const explain = page.getByRole("button",{name:"Expliquer la ligne"});
  await expect(explain).toBeFocused();
  await expect(explain).toHaveAccessibleDescription("Ligne 3 Champs d’événement ou d’outil invalides");
  await explain.press("Enter");
  const input = page.getByLabel("Ligne du fichier",{exact:true});
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("3");
  await expect(page.locator("#line-feedback")).toContainText("Champs d’événement ou d’outil invalides");
  await input.press("Shift+Escape");
  await expect(input).toHaveValue("3");
  await input.press("Escape");
  await expect(translated).toBeFocused();
  await expect(translated).toHaveValue("3");
  await expect(input).toHaveValue("");
  await expect(page.locator("#line-feedback")).toBeEmpty();
  await translated.press("ArrowUp");
  await explain.press("Enter");
  await expect(input).toHaveValue("2");
  await input.fill("3");
  await input.press("Escape");
  await expect(input).toBeFocused();
  expect(await page.locator("html").evaluate(root => root.scrollWidth)).toBe(320);
  await upload(page,await readFile("examples/codex.jsonl","utf8"));
  await expect(page.locator("#skipped-line option")).toHaveCount(0);
  await expect(page.locator("#session-reason")).toBeEmpty();
  await expect(page.locator("#explain-position")).toBeEmpty();
  await expect(explain).toBeHidden();
});

test("source lookup separates malformed lines from retained calls and baseline warnings", async ({page}) => {
  await open(page);
  const sample = await readFile("examples/malformed-recovery.jsonl","utf8");
  await upload(page,sample.replace("\n\n","\nnull\n"));
  await expect(page.locator("#status")).toContainText("Skipped malformed lines: 2");
  await upload(page,"null\n" + sample,"#baseline");
  const input = page.locator("#source-line");
  const feedback = page.locator("#line-feedback");
  await input.fill("1");
  await input.press("Enter");
  await expect(feedback).toHaveText("No loop spans that line.");
  await input.fill("3");
  await input.press("Enter");
  await expect(feedback).toHaveText("Skipped malformed line — Invalid event or tool fields");
  await page.locator("#language").click();
  await expect(feedback).toHaveText("Ligne invalide ignorée — Champs d’événement ou d’outil invalides");
  await input.fill("2");
  await input.press("Enter");
  await page.locator("#near").check();
  await expect(feedback).toHaveText("Ligne invalide ignorée — Ligne JSON invalide");
  await page.locator("#lookup-unit").selectOption("call");
  await input.fill("2");
  await input.press("Enter");
  await expect(page.locator("#list button[aria-pressed=true]")).toBeFocused();
});

test("near lookup targets the requested call and respects filters", async ({page}) => {
  await page.setViewportSize({width:320,height:720});
  await open(page,"looplens.html");
  await page.locator("#file").setInputFiles("examples/openai-shell.jsonl");
  await expect(page.locator("#total")).toHaveText("3");
  const input = page.locator("#source-line");
  const action = page.locator("#lookup-near");
  await input.fill("3");
  await input.press("Enter");
  await expect(action).toHaveAccessibleName("Enable near matches and find loop");
  await input.press("Escape");
  await expect(action).toBeHidden();
  await page.locator("#lookup-unit").selectOption("call");
  await page.locator("#search").fill("absent-command");
  await input.fill("3");
  await input.press("Enter");
  await page.locator("#language").click();
  await expect(action).toHaveAccessibleName("Inclure les appels similaires et trouver la boucle");
  await expect(action).toHaveAccessibleDescription(/contient l’appel 3/);
  expect(await page.locator("html").evaluate(root => root.scrollWidth)).toBe(320);
  await action.press("Enter");
  await expect(page.locator("#near")).toBeChecked();
  await expect(action).toBeHidden();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("3");
  await expect(page.locator("#search")).toHaveValue("absent-command");
  await expect(page.locator("#line-feedback")).toContainText("Modifiez les filtres");
  const clear = page.locator("#lookup-clear");
  await expect(clear).toHaveAccessibleName("Effacer les filtres et trouver la boucle");
  await expect(clear).toHaveAccessibleDescription(/contient l’appel 3. Modifiez les filtres/);
  await clear.press("Enter");
  await expect(page.locator("#near")).toBeChecked();
  await expect(page.locator("#search")).toHaveValue("");
  await expect(page.locator("#list button[aria-pressed=true]")).toBeFocused();
  await expect(clear).toBeHidden();
});

test("clear filters and find loop selects the requested source line after sorting", async ({page}) => {
  await open(page);
  const rows = ["read","read","list","list","list"].map((name,index) =>
    JSON.stringify({object:"response",output:[
      {type:"function_call",call_id:String(index),name,arguments:"{}"}
    ]}));
  await upload(page,rows.join("\n"));
  await expect(page.locator("#total")).toHaveText("5");
  await page.locator("#sort").selectOption("repeats");
  await page.locator("#search").fill("absent");
  await page.locator("#token-minimum").selectOption("100");
  const input = page.locator("#source-line");
  const clear = page.locator("#lookup-clear");
  await input.fill("1");
  await input.press("Enter");
  await expect(clear).toHaveAccessibleName("Clear filters and find loop");
  await expect(clear).toHaveAccessibleDescription(/spans line 1/);
  await input.fill("2");
  await input.press("Enter");
  await expect(clear).toHaveAccessibleDescription(/spans line 2/);
  await input.fill("999");
  await expect(clear).toBeHidden();
  await input.press("Enter");
  await expect(clear).toBeHidden();
  await input.fill("1");
  await input.press("Enter");
  await clear.press("Space");
  await expect(page.locator("#token-minimum")).toHaveValue("0");
  await expect(page.locator("#sort")).toHaveValue("repeats");
  await expect(page.locator("#line-feedback")).toBeEmpty();
  const result = page.locator("#list button[aria-pressed=true]");
  await expect(result).toBeFocused();
  await expect(result).toHaveAccessibleDescription("Lines 1–2");
  await expect(page.locator("#list button").nth(1)).toBeFocused();
});

test("pending source line feedback updates across language and matching mode changes", async ({page}) => {
  await open(page);
  await page.locator("#file").setInputFiles("examples/near-match.jsonl");
  const input = page.locator("#source-line");
  const feedback = page.locator("#line-feedback");
  await input.fill("3");
  await input.press("Enter");
  await expect(feedback).toHaveText("A near match spans line 3. Turn on Include near matches.");
  await page.locator("#language").click();
  await expect(feedback).toHaveText("Une boucle d’appels similaires couvre la ligne 3. Activez « Inclure les appels similaires ».");
  await page.locator("#near").focus();
  await page.locator("#near").press("Space");
  await expect(feedback).toContainText("Une boucle couvre la ligne 3.");
  await expect(page.locator("#near")).toBeFocused();
  await expect(input).toHaveValue("3");
  await input.press("Enter");
  await expect(feedback).toBeEmpty();
  await expect(page.locator("#list button[aria-pressed=true]")).toBeFocused();
});

test("reusing exact loops keeps separate selections when there is no retry metadata", async ({page}) => {
  await open(page,"looplens.html");
  const list = page.locator("#list button");
  const near = page.locator("#near");
  await list.nth(1).click();
  await near.check();
  await list.nth(2).click();
  await near.uncheck();
  await expect(list.nth(1)).toHaveAttribute("aria-pressed","true");
  await near.check();
  await expect(list.nth(2)).toHaveAttribute("aria-pressed","true");
});

test("exact and near modes restore their independent loop selections", async ({page}) => {
  await open(page);
  const rows = [[1,"alpha"],[1,"alpha"],[2,"alpha"],[2,"alpha"],[1,"beta"],[2,"beta"]].map(([timeout,path]) =>
    JSON.stringify({role:"assistant",content:[{type:"tool_use",name:"Read",input:{path,timeout}}]}));
  await upload(page,rows.join("\n"));
  const list = page.locator("#list button");
  const selected = page.locator("#list button[aria-pressed=true]");
  const near = page.locator("#near");
  await list.nth(1).click();
  await expect(selected).toContainText("Calls 3–4");
  await near.check();
  await list.nth(1).click();
  await expect(selected).toContainText("Calls 5–6");
  await near.uncheck();
  await expect(selected).toContainText("Calls 3–4");
  await near.check();
  await expect(selected).toContainText("Calls 5–6");
  await expect(page.locator("#detail")).toContainText("beta");
});

test("switching language keeps scroll and selection on a later results page", async ({page}) => {
  await open(page);
  const rows = Array.from({length:180}, (_,i) => {
    const row = JSON.stringify({role:"assistant",content:[{type:"tool_use",name:"Read",input:{path:"result-" + i}}]});
    return [row,row];
  });
  await upload(page,rows.flat().join("\n"));
  await page.getByLabel("Source line").fill("250");
  await page.getByRole("button",{name:"Find loop"}).click();
  const list = page.locator("#list");
  const position = await list.evaluate(node => {
    node.scrollTop += 85;
    return node.scrollTop;
  });
  await page.locator("#language").click();
  await expect(page.locator("#list button[aria-pressed=true]")).toHaveAttribute("aria-description","Lignes 249–250");
  expect(await list.evaluate(node => node.scrollTop)).toBe(position);
});

test("source lookup selects the earliest matching loop when two share a line", async ({page}) => {
  await open(page);
  const content = ["first","first","second","second","second"].map(path =>
    ({type:"tool_use",name:"Read",input:{path}}));
  await upload(page,JSON.stringify({role:"assistant",content}));
  await expect(page.locator("#total")).toHaveText("5");
  await page.locator("#sort").selectOption("passes");
  const selected = page.locator("#list button[aria-pressed=true]");
  await expect(page.locator("#list button").first()).toContainText("Calls 3–5");
  await page.locator("#list button").first().click();
  await expect(selected).toContainText("Calls 3–5");
  await page.getByLabel("Source line").fill("1");
  await page.getByRole("button",{name:"Find loop"}).click();
  await expect(selected).toBeFocused();
  await expect(selected).toContainText("Calls 1–2");
  await page.locator("#file").setInputFiles("examples/multi-step.jsonl");
  await expect(page.locator("#total")).toHaveText("4");
  await page.getByLabel("Source line").fill("2");
  await page.getByRole("button",{name:"Find loop"}).click();
  await expect(selected).toHaveAttribute("aria-description","Lines 1–7");
});

test("French source line labels and retry disclosures fit at 320 pixels", async ({page}) => {
  await page.setViewportSize({width:320,height:750});
  await open(page);
  await page.locator("#language").click();
  await page.locator("#near").check();
  const example = await readFile("examples/near-match.jsonl","utf8");
  await upload(page,"\n".repeat(100000) + example);
  await page.getByLabel("Ligne du fichier").fill("100003");
  await page.getByRole("button",{name:"Trouver la boucle"}).click();
  await expect(page.locator("#list button[aria-pressed=true]")).toBeFocused();
  await expect(page.locator("#detail .step-line")).toHaveText("Ligne 100001");
  const summary = page.locator("#detail summary");
  await summary.press("Enter");
  await expect(page.locator("#detail details p").last()).toContainText("Ligne 100003");
  await summary.press("Enter");
  await expect(page.locator("#detail details")).not.toHaveAttribute("open","");
  for (const selector of ["html","#detail","#line-lookup"]) {
    expect(await page.locator(selector).evaluate(node => node.scrollWidth - node.clientWidth)).toBe(0);
  }
});

test("first import errors distinguish JSON lines, nested arguments and invalid fields privately", async ({page}) => {
  await page.setViewportSize({width:320,height:740});
  await open(page);
  const valid = await readFile("examples/codex.jsonl","utf8");
  const call = args => JSON.stringify({type:"response_item",payload:{
    type:"function_call",name:"read",arguments:args
  }});
  await upload(page,[call("private argument"),"private row",valid].join("\n"));
  const session = page.locator("#session-input");
  await expect(session).toContainText("First error: Invalid JSON in tool arguments");
  await upload(page,["null",call("private argument"),valid].join("\n"),"#baseline");
  const baseline = page.locator("#baseline-input");
  await expect(baseline).toContainText("First error: Invalid event or tool fields");
  const status = page.locator("#status");
  await expect(status).toContainText("Skipped malformed lines: 2 (first at line 1) — Invalid JSON in tool arguments");
  await expect(status).toContainText("Skipped baseline lines: 2 (first at line 1) — Invalid event or tool fields");
  await expect(status).not.toContainText("private");
  await page.locator("#diagnostics summary").click();
  await expect(page.locator("#diagnostics")).not.toContainText("private");
  await page.locator("#language").click();
  await expect(session).toContainText("Première erreur : JSON invalide dans les arguments de l’outil");
  await expect(baseline).toContainText("Champs d’événement ou d’outil invalides");
  await expect(status).toContainText("Lignes invalides ignorées : 2 (première à la ligne 1) — JSON invalide dans les arguments de l’outil");
  await expect(status).toContainText("Lignes de référence ignorées : 2 (première à la ligne 1) — Champs d’événement ou d’outil invalides");
  expect(await page.locator("html").evaluate(root => root.scrollWidth)).toBe(320);
});

test("import details list malformed line numbers without exposing skipped records", async ({page}) => {
  await open(page);
  await page.locator("#file").setInputFiles("examples/malformed-recovery.jsonl");
  await expect(page.locator("#session-input")).toContainText("Malformed line numbers: 2");
  const example = await readFile("examples/multi-step.jsonl","utf8");
  await upload(page,"{synthetic skipped content\n".repeat(23) + example,"#baseline");
  await page.locator("#diagnostics summary").click();
  await expect(page.locator("#session-input")).toContainText("Malformed line numbers: 2");
  const baseline = page.locator("#baseline-input");
  await expect(baseline).toContainText("18, 19, 20 · More malformed lines: 3");
  await expect(baseline).not.toContainText("synthetic skipped content");
  await expect(baseline).toContainText("First error: Invalid JSON line");
  await page.locator("#language").click();
  await expect(page.locator("#session-input")).toContainText("Numéros des lignes invalides : 2");
  await expect(baseline).toContainText("Autres lignes invalides : 3");
});

test("long estimates use localized minutes and fractional seconds in details and sorted lists", async ({page}) => {
  await open(page);
  await page.locator("#file").setInputFiles("examples/reversed-time.jsonl");
  await expect(page.locator("#loop-estimate")).toContainText("Timed intervals: 1 / 2");
  await page.locator("#sort").selectOption("time");
  const longestMeasured = page.locator("#list button").first();
  await longestMeasured.click();
  await expect(longestMeasured.locator("small")).toHaveText("~1 min 15.25 s");
  await expect(page.locator("#loop-estimate")).toContainText("~1 min 15.25 s");
  await page.locator("#language").click();
  await expect(longestMeasured.locator("small")).toHaveText("~1 min 15,25 s");
  await expect(page.locator("#loop-estimate")).toContainText("~1 min 15,25 s");
  await expect(page.locator("#estimate")).toContainText("durée indisponible");
});

test("filter changes replace long previews and preserve exact limits", async ({page}) => {
  await open(page);
  const row = path => JSON.stringify({role:"assistant",content:[{type:"tool_use",name:"Read",input:{path}}]});
  const exact = "a".repeat(500);
  const large = "b".repeat(1024 * 1024) + "tail";
  await upload(page,[exact,exact,large,large].map(row).join("\n"));
  await expect(page.locator("#total")).toHaveText("4");
  const search = page.locator("#search");
  const preview = page.locator("#detail span");
  await expect(preview).toHaveText(exact);
  for (let i = 0; i < 3; i++) {
    await search.fill("tail");
    await expect(preview).toHaveText("b".repeat(500) + "…");
    await search.fill("absent");
    await expect(page.locator("#detail")).toBeEmpty();
    await search.fill("aaa");
    await expect(preview).toHaveText(exact);
  }
});

test("light mobile imports keep long tools and malformed baseline details accessible", async ({page}) => {
  const {AxeBuilder} = require("@axe-core/playwright");
  await page.setViewportSize({width:320,height:680});
  await open(page);
  await page.locator("#theme").press("Enter");
  await expect(page.locator("#theme")).toHaveAttribute("aria-pressed","true");
  const row = JSON.stringify({role:"assistant",content:[
    {type:"tool_use",name:"Read".repeat(200),input:{path:"source".repeat(200)}}
  ]});
  await upload(page,row + "\n" + row);
  await expect(page.locator("#total")).toHaveText("2");
  await page.locator("#baseline").setInputFiles("examples/malformed-recovery.jsonl");
  await expect(page.locator("#status")).toContainText("Skipped baseline lines: 1");
  await page.locator("#diagnostics summary").press("Enter");
  await expect(page.locator("#baseline-input")).toBeVisible();
  await page.locator("#source-line").fill("2");
  await page.keyboard.press("Enter");
  await expect(page.locator("#list button")).toBeFocused();
  expect(await page.locator("html").evaluate(root => root.scrollWidth)).toBe(320);
  const result = await new AxeBuilder({page}).analyze();
  expect(result.violations.map(rule => [rule.id,rule.nodes.map(node => node.target)])).toEqual([]);
});

test("timing filters isolate incomplete loops and reset on clear and import", async ({page}) => {
  await open(page);
  await page.locator("#file").setInputFiles("examples/reversed-time.jsonl");
  await expect(page.locator("#total")).toHaveText("5");
  const timing = page.locator("#timing");
  const results = page.locator("#list button");
  await timing.selectOption("unavailable");
  await expect(results).toHaveText([/Calls 1–3/]);
  await timing.selectOption("measured");
  await expect(results).toHaveText([/Calls 4–5/]);
  await page.locator("#language").click();
  await expect(timing).toHaveValue("measured");
  await expect(timing.locator("option:checked")).toHaveText("Durée mesurée");
  await page.locator("#clear-filters").click();
  await expect(results).toHaveCount(2);
  await timing.selectOption("unavailable");
  await page.locator("#file").setInputFiles("examples/codex.jsonl");
  await expect(timing).toHaveValue("");
  await expect(results).toHaveCount(1);
});

test("reversed and missing timestamp filters follow changes in matching mode", async ({page}) => {
  await open(page);
  const row = (path,timeout,timestamp) => JSON.stringify({
    timestamp,role:"assistant",content:[{type:"tool_use",name:"Read",input:{path,timeout}}]
  });
  await upload(page,[row("one",1,"2026-01-01T00:00:03Z"),row("one",2,"2026-01-01T00:00:01Z"),
    row("two",1),row("two",1)].join("\n"));
  await expect(page.locator("#total")).toHaveText("4");
  const timing = page.locator("#timing");
  const sort = page.locator("#sort");
  await sort.selectOption("span");
  const buttons = page.locator("#list button");
  await timing.selectOption("reversed");
  await expect(buttons).toHaveCount(0);
  await page.locator("#near").check();
  await expect(sort).toHaveValue("span");
  await expect(timing).toHaveValue("reversed");
  await expect(buttons.first().locator("small")).toHaveText("Lines 1–2");
  await expect(buttons).toHaveText([/Calls 1–2/]);
  await timing.selectOption("missing");
  await expect(buttons).toHaveText([/Calls 3–4/]);
  await page.locator("#changes-only").check();
  await expect(buttons).toHaveCount(0);
  await timing.selectOption("reversed");
  await expect(buttons).toHaveText([/Calls 1–2/]);
});

test("source span sort counts blank lines and breaks equal spans in session order", async ({page}) => {
  await open(page);
  const span = page.locator('#sort option[value="span"]');
  await expect(span).toBeDisabled();
  const row = path => JSON.stringify({role:"assistant",content:[{type:"tool_use",name:"Read",input:{path}}]});
  await upload(page,[row("a"),row("a"),row("b"),"","",row("b"),row("c"),row("c")].join("\n"));
  await expect(page.locator("#total")).toHaveText("6");
  await page.locator("#sort").selectOption("span");
  const ranges = page.locator("#list button small");
  await expect(ranges).toHaveText(["Lines 3–6","Lines 1–2","Lines 7–8"]);
  await page.locator("#source-line").fill("4");
  await page.keyboard.press("Enter");
  await expect(page.locator("#list button").first()).toBeFocused();
  await page.locator("#language").click();
  await expect(ranges.first()).toHaveText("Lignes 3–6");
  await page.locator("#reset").click();
  await expect(span).toBeDisabled();
  await expect(page.locator("#sort")).toHaveValue("position");
});

test("token minimum counts repeated arguments and includes equality in near mode", async ({page}) => {
  await open(page);
  await page.locator("#file").setInputFiles("examples/near-match.jsonl");
  await expect(page.locator("#total")).toHaveText("2");
  const minimum = page.locator("#token-minimum");
  await minimum.selectOption("10");
  const results = page.locator("#list button");
  await expect(results).toHaveCount(0);
  await page.locator("#near").check();
  await expect(results).toHaveCount(1);
  await expect(page.locator("#loop-estimate")).toContainText("~10 argument tokens");
  await expect(minimum).toHaveValue("10");
  await minimum.selectOption("100");
  await expect(results).toHaveCount(0);
  await page.locator("#language").click();
  await expect(minimum.locator("option:checked")).toHaveText("100 jetons répétés ou plus");
  await page.locator("#clear-filters").click();
  await expect(minimum).toHaveValue("0");
  await expect(results).toHaveCount(1);
});

test("filtered costs change with the query while the session totals stay visible", async ({page}) => {
  await open(page);
  const cost = page.locator("#filtered-cost");
  await expect(cost).toBeHidden();
  await page.locator("#search").fill("session");
  await expect(cost).toHaveText("Filtered repeats · 12 · ~96 argument tokens · Timed intervals: 0 / 12");
  await expect(page.locator("#repeats")).toHaveText("19");
  await page.locator("#search").fill("absent");
  await expect(cost).toHaveText("Filtered repeats · 0 · ~0 argument tokens");
  await page.locator("#clear-filters").click();
  await expect(cost).toBeHidden();
  await expect(cost).toBeEmpty();
});

test("filtered totals span all pages while detailed downloads include excluded loops", async ({page}) => {
  await open(page);
  const rows = Array.from({length:102},(_,index) => {
    const path = index ? "a" + String(index).padStart(3,"0") : "b000";
    const timestamp = index === 101 ? "2026-01-01T00:00:00Z" : undefined;
    const row = JSON.stringify({timestamp,role:"assistant",content:[{type:"tool_use",name:"Read",input:{path}}]});
    return row + "\n" + row;
  });
  await upload(page,rows.join("\n"));
  await expect(page.locator("#total")).toHaveText("204");
  await page.locator("#search").fill("read a");
  const cost = page.locator("#filtered-cost");
  await expect(cost).toHaveText("Filtered repeats · 101 · ~404 argument tokens · Timed intervals: 1 / 101");
  await page.locator("#next").click();
  await expect(page.locator("#list button")).toHaveCount(1);
  await page.locator("#language").click();
  await expect(cost).toHaveText("Répétitions filtrées · 101 · ~404 jetons d’arguments · Intervalles mesurés : 1 / 101");
  const pending = page.waitForEvent("download");
  await page.locator("#save-loops").click();
  const {session} = JSON.parse(await readFile(await (await pending).path(),"utf8"));
  expect(session.loopDetails).toHaveLength(102);
  expect(session.repeats).toBe(102);
  expect(session.tokens).toBe(408);
});

test("Escape in source lookup clears pending feedback and preserves search and focus", async ({page}) => {
  await open(page);
  await page.locator("#file").setInputFiles("examples/reversed-time.jsonl");
  const input = page.locator("#source-line");
  await expect(input).toBeVisible();
  await page.locator("#search").fill("Read");
  await input.fill("5");
  await input.press("Enter");
  await expect(page.locator("#line-feedback")).toContainText("Change the filters");
  await input.press("Escape");
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("");
  await expect(page.locator("#line-feedback")).toBeEmpty();
  await expect(page.locator("#search")).toHaveValue("Read");
  await expect(page.locator("#list button")).toHaveCount(1);
});

test("ordered lookup reaches the last filtered loop and distinguishes gaps from hidden rows", async ({page}) => {
  await open(page);
  const rows = [];
  for (let i = 0; i < 410; i++) {
    const path = (i % 2 ? "odd" : "even") + i;
    const row = JSON.stringify({role:"assistant",content:[{type:"tool_use",name:"Read",input:{path}}]});
    rows.push(row,row,"");
  }
  await upload(page,rows.join("\n"));
  await expect(page.locator("#total")).toHaveText("820");
  await page.locator("#search").fill("odd");
  const input = page.locator("#source-line");
  for (const [value,expected] of [["1226","Change the filters"],["1227","No loop spans"]]) {
    await input.fill(value);
    await input.press("Enter");
    await expect(page.locator("#line-feedback")).toContainText(expected);
  }
  await input.fill("1229");
  await input.press("Enter");
  await expect(page.locator("#list button").last()).toBeFocused();
  await expect(page.locator("#detail")).toContainText("odd409");
});

test("200% CSS zoom preserves keyboard access through empty and filtered results", async ({page}) => {
  await page.setViewportSize({width:680,height:800});
  await open(page);
  await page.addStyleTag({content:"body { zoom: 200% }"});
  await page.locator("#file").setInputFiles("examples/reversed-time.jsonl");
  await expect(page.locator("#line-lookup")).toBeVisible();
  await page.locator("#language").press("Enter");
  await page.keyboard.press("Control+/");
  const search = page.locator("#search");
  await expect(search).toBeFocused();
  await page.keyboard.type("absent");
  await expect(page.locator("#list button")).toHaveCount(0);
  await page.keyboard.press("Tab");
  await expect(page.locator("#category")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Escape");
  await page.keyboard.type("Bash");
  await expect(page.locator("#list button")).toHaveCount(1);
  await page.locator("#source-line").pressSequentially("5");
  await page.keyboard.press("Enter");
  await expect(page.locator("#list button")).toBeFocused();
  expect(await page.locator("html").evaluate(root => root.scrollWidth)).toBe(680);
});

test("alias traces stay inside the selected mode's loop when retry timeouts change", async ({page}) => {
  await open(page,"looplens.html");
  const rows = [500,500,500,900].map((timeout,index) => JSON.stringify({
    type:"tool.execution_start",data:{
      toolCallId:String(index),toolName:index === 3 ? "workspace_retry" : "legacy_view",
      mcpServerName:"workspace",mcpToolName:"view",arguments:{path:"a",timeout}
    }
  }));
  await upload(page,rows.join("\n"));
  await expect(page.locator("#total")).toHaveText("4");
  await page.locator("#search").fill("workspace");
  for (const near of [false,true,false,true]) {
    await page.locator("#near").setChecked(near);
    await expect(page.locator("#list button")).toContainText(near ? "Calls 1–4" : "Calls 1–3");
    const trace = page.locator(".alias-match");
    if (near) await expect(trace).toHaveText("Matching alias at line 4 · Pass 4 · workspace_retry");
    else await expect(trace).toHaveCount(0);
  }
});

test("Copilot alias traces follow call order across steps in both modes", async ({page}) => {
  await open(page,"looplens.html");
  const aliases = ["initial_view","shared_edit","shared_view","later_edit","later_view","final_edit"];
  const rows = aliases.map((toolName,index) => JSON.stringify({
    type:"tool.execution_start",data:{
      toolCallId:String(index),toolName,mcpServerName:"workspace",
      mcpToolName:index % 2 ? "edit" : "view",arguments:{path:"a",timeout:500}
    }
  }));
  await upload(page,rows.join("\n"));
  await expect(page.locator("#total")).toHaveText("6");
  for (const near of [true,false]) {
    await page.locator("#near").setChecked(near);
    await page.locator("#search").fill("shared_");
    await expect(page.locator(".alias-match")).toHaveText("Matching alias at line 2 · Pass 1 · shared_edit");
    await page.locator("#category").selectOption("Read");
    await expect(page.locator(".alias-match")).toHaveText("Matching alias at line 3 · Pass 2 · shared_view");
    await page.locator("#category").selectOption("");
    await page.locator("#search").fill("later_");
    await expect(page.locator(".alias-match")).toHaveText("Matching alias at line 4 · Pass 2 · later_edit");
  }
});

test("cached Copilot aliases stay with their step and category across passes", async ({page}) => {
  await open(page,"looplens.html");
  const rows = [];
  for (let pass = 0; pass < 10; pass++) {
    for (const tool of ["view","edit"]) {
      const prefix = pass === 9 ? "Last" : pass === 0 ? "original" : "middle";
      rows.push(JSON.stringify({type:"tool.execution_start",data:{
        toolCallId:String(rows.length),toolName:prefix + "_" + tool,
        mcpToolName:tool,mcpServerName:"workspace",arguments:{path:"a"}
      }}));
    }
  }
  await upload(page,rows.join("\n"));
  await expect(page.locator("#total")).toHaveText("20");
  const results = page.locator("#list button");
  await page.locator("#search").fill("missing");
  await expect(results).toHaveCount(0);
  await page.locator("#search").fill("last_edit");
  await expect(results).toHaveCount(1);
  await page.locator("#category").selectOption("Read");
  await expect(results).toHaveCount(0);
  await page.locator("#search").fill("last_view");
  await expect(results).toHaveCount(1);
  await expect(page.locator("#detail div").first()).toContainText("Matching alias at line 19 · Pass 10 · Last_view");
  await page.locator("#search").fill("middle_view");
  await expect(page.locator(".alias-match")).toHaveText("Matching alias at line 3 · Pass 2 · middle_view");
  await page.locator("#near").check();
  await expect(results).toHaveCount(1);
  await page.locator("#category").selectOption("Edit");
  await expect(results).toHaveCount(0);
  await page.locator("#search").fill("last_edit");
  await expect(results).toHaveCount(1);
  await page.locator("#near").uncheck();
  await expect(results).toHaveCount(1);
  await expect(page.locator("#detail div").nth(1)).toContainText("Matching alias at line 20 · Pass 10 · Last_edit");
  await page.evaluate(() => { location.hash = "fr"; });
  await expect(page.locator("#detail")).toContainText("Alias trouvé à la ligne 20 · Passage 10 · Last_edit");
  await page.locator("#search").fill("workspace.edit");
  await expect(page.locator("#detail")).not.toContainText("Last_edit");
});

test("Copilot MCP search finds aliases from either pass and excludes unrelated calls", async ({page}) => {
  await open(page,"looplens.html");
  await checkCopilotAliases(page,"examples/copilot-mcp.jsonl");
});

test("offline Copilot SDK downloads match CLI timing and source locations in both modes", async ({page}) => {
  const {execFileSync} = require("node:child_process");
  const requests = await open(page,"looplens.html");
  const sample = "examples/copilot-sdk.jsonl";
  await page.locator("#file").setInputFiles(sample);
  await expect(page.locator("#name")).toHaveText("GitHub Copilot");
  for (const near of [false,true]) {
    await page.locator("#near").setChecked(near);
    const ready = page.waitForEvent("download");
    await page.locator("#save-loops").click();
    const content = await readFile(await (await ready).path(),"utf8");
    const args = ["cli.js","--loops",sample];
    if (near) args.push("--near");
    expect(content).toBe(execFileSync(process.execPath,args,{encoding:"utf8"}));
    const {session} = JSON.parse(content);
    expect(session.seconds).toBe(4);
    expect(session.loopDetails[0]).toMatchObject({firstLine:2,firstRepeatLine:4,lastLine:6});
    expect(content).not.toContain("src/demo.ts");
  }
  expect(requests).toEqual([]);
});

test("French timing filters and summaries remain keyboard accessible at 320px", async ({page}) => {
  await page.setViewportSize({width:320,height:800});
  await open(page);
  await page.locator("#file").setInputFiles("examples/mixed-timing.jsonl");
  await expect(page.locator("#total")).toHaveText("5");
  await page.locator("#language").click();
  await page.locator("#steps").focus();
  await page.keyboard.press("Tab");
  const timing = page.locator("#timing");
  await expect(timing).toBeFocused();
  await timing.selectOption("missing");
  await expect(page.locator("#filtered-cost")).toContainText("Répétitions filtrées · 4");
  await page.keyboard.press("Tab");
  await expect(page.locator("#token-minimum")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(timing).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("comparison shows usable intervals in each file even when a total is unavailable", async ({page}) => {
  const {execFileSync} = require("node:child_process");
  const requests = await open(page,"looplens.html");
  const current = "examples/mixed-timing.jsonl";
  const baseline = "examples/reversed-time.jsonl";
  await page.locator("#file").setInputFiles(current);
  await expect(page.locator("#total")).toHaveText("5");
  await page.locator("#baseline").setInputFiles(baseline);
  const comparison = page.locator("#comparison");
  await expect(comparison).toContainText("Timed repeats (current, baseline): 1 / 4, 2 / 3");
  await page.locator("#diagnostics summary").click();
  await expect(page.locator("#session-input")).toContainText(
    "First untimed repeat at line 2 · Timing issues: missing timestamps, reversed timestamps");
  await expect(page.locator("#baseline-input")).toContainText(
    "First untimed repeat at line 2 · Timing issues: reversed timestamps");
  await page.locator("#language").click();
  await expect(page.locator("#baseline-input")).toContainText(
    "Intervalles mesurés : 2 / 3 · Première répétition non chronométrée à la ligne 2 · Problèmes d’horodatage : horodatages inversés");
  await expect(comparison).toContainText("Répétitions chronométrées (session, référence) : 1 / 4, 2 / 3");
  const pending = page.waitForEvent("download");
  await page.locator("#save-loops").click();
  const content = await readFile(await (await pending).path(),"utf8");
  expect(content).toBe(execFileSync(process.execPath,["cli.js","--loops",current,baseline],{encoding:"utf8"}));
  const reports = JSON.parse(content);
  expect(reports.session.timingIssues).toEqual(["missing","reversed"]);
  expect(reports.baseline.timingIssues).toEqual(["reversed"]);
  expect(requests).toEqual([]);
});

test("duration labels preserve milliseconds at minute boundaries and measured zero", async ({page}) => {
  await open(page);
  const rows = [0,59999,60000,60001].flatMap((duration,index) => [0,duration].map(ms =>
    JSON.stringify({timestamp:new Date(ms).toISOString(),role:"assistant",
      content:[{type:"tool_use",name:"Read",input:{path:String(index)}}]})));
  await upload(page,rows.join("\n"));
  await expect(page.locator("#total")).toHaveText("8");
  await page.locator("#timing").selectOption("measured");
  await page.locator("#sort").selectOption("time");
  const times = page.locator("#list button small");
  await expect(times).toHaveText(["~1 min 0.001 s","~1 min 0 s","~59.999 s","~0 s"]);
  await page.locator("#language").click();
  await expect(times).toHaveText(["~1 min 0,001 s","~1 min 0 s","~59,999 s","~0 s"]);
});

test("comparison controls are keyboard reachable at 200 percent zoom", async ({page}) => {
  await page.setViewportSize({width:680,height:800});
  await open(page);
  await page.addStyleTag({content:"body { zoom: 200% }"});
  await page.locator("#baseline").setInputFiles("examples/copilot-sdk.jsonl");
  await expect(page.locator("#comparison")).toContainText("GitHub Copilot");
  await page.locator("#near").focus();
  await page.keyboard.press("Tab");
  await expect(page.locator("#baseline")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.locator("#clear")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#comparison")).toBeEmpty();
  await expect(page.locator("#baseline")).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(680);
});

test("clearing a timing filter on the last page preserves selection and restores search focus", async ({page}) => {
  await open(page);
  const rows = Array.from({length:103},(_,index) => {
    const timestamp = index > 0 ? "2026-01-01T00:00:00Z" : undefined;
    const row = JSON.stringify({timestamp,role:"assistant",
      content:[{type:"tool_use",name:"Read",input:{path:"file-" + index}}]});
    return row + "\n" + row;
  });
  await upload(page,rows.join("\n"));
  await expect(page.locator("#total")).toHaveText("206");
  const timing = page.locator("#timing");
  await timing.selectOption("measured");
  await page.locator("#source-line").fill("206");
  await page.locator("#source-line").press("Enter");
  const selected = page.locator("#list button[aria-pressed=true]");
  await expect(selected).toHaveText(/Calls 205–206/);
  await expect(page.locator("#next")).toBeDisabled();
  await page.locator("#clear-filters").press("Enter");
  await expect(page.locator("#search")).toBeFocused();
  await expect(selected).toHaveText(/Calls 205–206/);
  await expect(page.locator("#list button")).toHaveCount(3);
  await expect(timing).toHaveValue("");
});

test("source lookup stays responsive after token filtering and a language switch", async ({page}) => {
  await open(page);
  const rows = Array.from({length:1200},(_,index) => {
    const path = "sample-" + index.toString().padStart(4,"0") + "-with-a-longer-argument-path";
    const row = JSON.stringify({role:"assistant",content:[
      {type:"tool_use",name:"Read",input:{path}}
    ]});
    return row + "\n" + row;
  });
  await upload(page,rows.join("\n"));
  await expect(page.locator("#total")).toHaveText("2400");
  await page.locator("#token-minimum").selectOption("10");
  await expect(page.locator("#filtered-cost")).toContainText("Filtered repeats · 1200");
  await page.locator("#language").click();
  await page.locator("#source-line").fill("2400");
  await page.locator("#source-line").press("Enter");
  const last = page.locator("#list button[aria-pressed=true]");
  await expect(last).toContainText("Appels 2399–2400");
  await expect(last).toBeFocused();
  await expect(page.locator("#next")).toBeDisabled();
  await expect(page.locator("#filtered-cost")).toContainText("Répétitions filtrées · 1200");
});

test("translated filter labels survive a new import during a pending baseline", async ({page}) => {
  await open(page);
  await page.locator("#file").setInputFiles("examples/mixed-timing.jsonl");
  await expect(page.locator("#total")).toHaveText("5");
  await page.locator("#language").click();
  await page.evaluate(() => {
    window.load({size:20,stream:() => new ReadableStream()},true);
  });
  await expect(page.locator("#status")).toHaveText("Lecture de la session de référence…");
  await page.locator("#file").setInputFiles("examples/copilot-sdk.jsonl");
  await expect(page.locator("#total")).toHaveText("4");
  await expect(page.locator("#category")).toHaveAttribute("aria-label","Type d’outil");
  await expect(page.locator("#timing")).toHaveAttribute("aria-label","Durée des répétitions");
  await expect(page.locator("#comparison")).toBeEmpty();
});

test("timing coverage filters separate partial, absent and zero-duration measurements", async ({page}) => {
  await open(page);
  const stamp = "2026-01-01T00:00:00Z";
  const row = (path,timestamp) => JSON.stringify({
    timestamp,role:"assistant",content:[{type:"tool_use",name:"Read",input:{path}}]
  });
  await upload(page,[row("partial",stamp),row("partial",stamp),row("partial"),
    row("none"),row("none"),row("full",stamp),row("full",stamp)].join("\n"));
  await expect(page.locator("#total")).toHaveText("7");
  const timing = page.locator("#timing");
  const results = page.locator("#list button");
  await timing.selectOption("unavailable");
  await expect(results).toHaveText([/Calls 1–3/,/Calls 4–5/]);
  await timing.selectOption("measured");
  await expect(results).toHaveText([/Calls 6–7/]);
  await timing.selectOption("partial");
  await expect(results).toHaveText([/Calls 1–3/]);
  await page.locator("#language").click();
  await expect(timing.locator("option:checked")).toHaveText("Intervalles partiellement mesurés");
  await timing.selectOption({label:"Aucun intervalle mesuré"});
  await expect(results).toHaveText([/Appels 4–5/]);
});

test("French timing coverage spans pages at 200% CSS zoom", async ({page}) => {
  await page.setViewportSize({width:680,height:800});
  await open(page);
  await page.addStyleTag({content:"body { zoom: 200% }"});
  const rows = Array.from({length:101},(_,index) => {
    const content = [{type:"tool_use",name:"Read",input:{path:"sample-" + index}}];
    const timed = JSON.stringify({role:"assistant",timestamp:"2026-01-01T00:00:00Z",content});
    return [timed,timed,JSON.stringify({role:"assistant",content})].join("\n");
  });
  await upload(page,rows.join("\n"));
  await expect(page.locator("#total")).toHaveText("303");
  await page.locator("#language").press("Enter");
  await page.locator("#timing").selectOption("partial");
  const summary = page.locator("#filtered-cost");
  await expect(summary).toContainText("Intervalles mesurés : 101 / 202");
  await page.locator("#next").press("Enter");
  await expect(page.locator("#list button")).toHaveText([/Appels 301–303/]);
  await expect(summary).toContainText("Intervalles mesurés : 101 / 202");
  expect(await summary.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(0);
  expect(await page.locator("html").evaluate(root => root.scrollWidth)).toBe(680);
});

test("two identical calls use singular wording in English and French", async ({page}) => {
  await open(page);
  await expect(page.locator("#note")).toContainText("calls after the first pass");
  const row = JSON.stringify({type:"assistant",message:{content:[
    {type:"tool_use",name:"Read",input:{file_path:"invented.ts"}}
  ]}});
  await upload(page, [row,row].join("\n"));
  await expect(page.locator("#note")).toContainText("1 call after the first pass");
  await page.locator("#language").click();
  await page.locator("#list button").first().click();
  await expect(page.locator("#note")).toContainText("1 appel après le premier passage");
});

test("a zero-repeat baseline clears previous timing coverage and exports zero seconds", async ({page}) => {
  await open(page,"looplens.html");
  await page.locator("#file").setInputFiles("examples/copilot-sdk.jsonl");
  await expect(page.locator("#total")).toHaveText("4");
  const baseline = page.locator("#baseline");
  const comparison = page.locator("#comparison");
  await baseline.setInputFiles("examples/reversed-time.jsonl");
  await expect(comparison).toContainText("Timed repeats (current, baseline): 2 / 2, 2 / 3");
  await baseline.setInputFiles("examples/near-match.jsonl");
  await expect(comparison).toContainText("Timed repeats (current, baseline): 2 / 2, 0 / 0");
  await expect(comparison).toContainText("argument tokens · +4 s");
  await expect(page.locator("#baseline-input")).not.toContainText("First untimed repeat");
  const pending = page.waitForEvent("download");
  await page.locator("#save-loops").click();
  const report = JSON.parse(await readFile(await (await pending).path(),"utf8"));
  expect(report.baseline).toMatchObject({
    repeats:0, timedIntervals:0, seconds:0, firstUntimedRepeatLine:null, timingIssues:[], loopDetails:[]
  });
  expect(report.secondsDelta).toBe(4);
});

test("measured filter follows near matches while comparison covers both full files", async ({page}) => {
  await open(page,"looplens.html");
  const retry = await readFile("examples/near-match.jsonl","utf8");
  const mixed = await readFile("examples/mixed-timing.jsonl","utf8");
  await upload(page,mixed.trimEnd() + "\n" + retry);
  await expect(page.locator("#total")).toHaveText("7");
  await page.locator("#diagnostics summary").click();
  const session = page.locator("#session-input");
  await expect(session).toContainText("Timed intervals: 1 / 4");
  await page.locator("#baseline").setInputFiles("examples/near-match.jsonl");
  const comparison = page.locator("#comparison");
  await expect(comparison).toContainText("Timed repeats (current, baseline): 1 / 4, 0 / 0");
  const timing = page.locator("#timing");
  await timing.selectOption("measured");
  for (const near of [true,false]) {
    await page.locator("#near").setChecked(near);
    await expect(timing).toHaveValue("measured");
    await expect(comparison).toContainText(near ? "2 / 5, 1 / 1" : "1 / 4, 0 / 0");
    await expect(session).toContainText(near ? "Timed intervals: 2 / 5" : "Timed intervals: 1 / 4");
    await expect(page.locator("#baseline-input")).toContainText(near ? "Timed intervals: 1 / 1" : "Timed intervals: 0 / 0");
    await expect(page.locator("#list button")).toHaveCount(near ? 1 : 0);
    await expect(page.locator("#filtered-cost")).toContainText(
      near ? "Timed intervals: 1 / 1" : "Filtered repeats · 0 · ~0 argument tokens");
  }
});

test("printing the standalone viewer expands all twelve steps of the selected loop", async ({page}) => {
  await open(page,"looplens.html");
  const pass = Array.from({length:12},(_,step) => JSON.stringify({
    role:"assistant",content:[{type:"tool_use",name:"Read",input:{path:"file-" + step}}]
  }));
  await upload(page,[...pass,...pass].join("\n"));
  await expect(page.locator("#total")).toHaveText("24");
  await page.locator("#list button").click();
  const detail = page.locator("#detail");
  await expect(detail).toContainText("file-11");
  const clipped = () => detail.evaluate(node => node.scrollHeight > node.clientHeight);
  expect(await clipped()).toBe(true);
  await page.emulateMedia({media:"print"});
  expect(await clipped()).toBe(false);
  await expect(detail.locator("b").first()).toHaveCSS("color","rgb(0, 0, 0)");
  await page.emulateMedia({media:"screen"});
  expect(await clipped()).toBe(true);
});

test("jump to untimed repeats follows the filtered sort across pages", async ({page}) => {
  await open(page,"looplens.html");
  const jump = page.locator("#first-gap");
  await expect(jump).toBeHidden();
  const rows = Array.from({length:102},(_,index) => {
    const row = JSON.stringify({role:"assistant",timestamp:index < 100 ? "2026-01-01T00:00:00Z" : null,
      content:[{type:"tool_use",name:"Read",input:{path:"item-" + index}}]});
    return Array(index === 101 ? 3 : 2).fill(row);
  });
  await upload(page,rows.flat().join("\n"));
  await expect(page.locator("#total")).toHaveText("205");
  await jump.press("Enter");
  const selected = page.locator("#list button[aria-pressed=true]");
  await expect(selected).toBeFocused();
  await expect(selected).toContainText("Calls 201–202");
  await page.locator("#sort").selectOption("repeats");
  await jump.click();
  await expect(selected).toContainText("Calls 203–205");
  await page.locator("#timing").selectOption("measured");
  await expect(jump).toBeHidden();
  await page.locator("#timing").selectOption("missing");
  await page.locator("#search").fill("item-100");
  await jump.click();
  await expect(selected).toContainText("Calls 201–202");
  await expect(page.locator("#search")).toHaveValue("item-100");
});

test("French timing jump fits at 320px and follows near-only retries", async ({page}) => {
  await page.setViewportSize({width:320,height:640});
  await open(page,"looplens.html");
  await page.locator("#language").click();
  const sample = await readFile("examples/near-match.jsonl","utf8");
  await upload(page,sample.replace('"2026-01-01T00:00:02Z"', 'null'));
  await expect(page.locator("#total")).toHaveText("2");
  const jump = page.getByRole("button",{name:"Aller à la première boucle avec des répétitions non chronométrées"});
  await expect(page.locator("#first-gap")).toBeHidden();
  const near = page.locator("#near");
  await near.check();
  await expect(jump).toBeVisible();
  expect(await jump.evaluate(node => node.scrollWidth <= node.clientWidth &&
    node.getBoundingClientRect().right <= node.ownerDocument.documentElement.clientWidth)).toBe(true);
  await jump.press("Space");
  await expect(page.locator("#list button[aria-pressed=true]")).toBeFocused();
  await expect(page.locator("#loop-estimate")).toContainText("Première répétition non chronométrée à la ligne 3");
  await near.uncheck();
  await expect(page.locator("#first-gap")).toBeHidden();
});

test("empty exact results offer confirmed near matches without changing mode until requested", async ({page}) => {
  await open(page,"looplens.html");
  const action = page.locator("#show-near");
  await expect(action).toBeHidden();
  await page.locator("#file").setInputFiles("examples/near-match.jsonl");
  await expect(action).toHaveText("Show near matches");
  await expect(action).toBeVisible();
  await expect(page.locator("#near")).not.toBeChecked();
  await expect(page.locator("#repeats")).toHaveText("0");
  await page.locator("#language").click();
  await expect(action).toHaveText("Afficher les appels similaires");
  await expect(page.locator("#note")).toContainText("Aucune répétition exacte.");
  await action.press("Enter");
  await expect(page.locator("#near")).toBeChecked();
  await expect(action).toBeHidden();
  await expect(page.locator("#repeats")).toHaveText("1");
  await expect(page.locator("#list button")).toBeFocused();
  await page.locator("#near").uncheck();
  await expect(action).toBeVisible();
  await upload(page,["a","b","c"].map(path => JSON.stringify({
    role:"assistant",content:[{type:"tool_use",name:"Read",input:{path}}]
  })).join("\n"));
  await expect(page.locator("#total")).toHaveText("3");
  await expect(action).toBeHidden();
});

test("near suggestion preserves filters and exports both files in the chosen mode", async ({page}) => {
  const {execFileSync} = require("node:child_process");
  await open(page,"looplens.html");
  const current = "examples/near-match.jsonl";
  const baseline = "examples/mixed-timing.jsonl";
  await page.locator("#file").setInputFiles(current);
  await expect(page.locator("#show-near")).toBeVisible();
  await page.locator("#baseline").setInputFiles(baseline);
  await expect(page.locator("#comparison")).toContainText("0 / 0, 1 / 4");
  await page.locator("#minimum").selectOption("2");
  async function verifyExport(...flags) {
    const pending = page.waitForEvent("download");
    await page.locator("#save-loops").click();
    const actual = await readFile(await (await pending).path(),"utf8");
    const expected = execFileSync(process.execPath,["cli.js","--loops",...flags,current,baseline],{encoding:"utf8"});
    expect(actual).toBe(expected);
  }
  await verifyExport();
  await page.locator("#show-near").press("Space");
  await expect(page.locator("#clear-filters")).toBeFocused();
  await expect(page.locator("#minimum")).toHaveValue("2");
  await expect(page.locator("#note")).toHaveText("No loops match these filters.");
  await expect(page.locator("#comparison")).toContainText("1 / 1, 1 / 4");
  await verifyExport("--near");
  await page.locator("#clear-filters").click();
  await expect(page.locator("#list button")).toHaveCount(1);
});

test("near-only timing gaps follow both inputs and clear in exact mode", async ({page}) => {
  const {spawnSync} = require("node:child_process");
  await open(page,"looplens.html");
  const sample = await readFile("examples/near-match.jsonl","utf8");
  const missing = sample.replace('"timestamp":"2026-01-01T00:00:02Z",',"");
  const reversed = sample.replace("00:00:02Z","00:00:00Z");
  await upload(page,missing);
  await expect(page.locator("#show-near")).toBeVisible();
  await upload(page,reversed,"#baseline");
  await expect(page.locator("#comparison")).toContainText("0 / 0, 0 / 0");
  await page.locator("#diagnostics summary").click();
  const details = page.locator("#diagnostics");
  await expect(details).not.toContainText("First untimed repeat");
  await page.locator("#show-near").click();
  await expect(page.locator("#session-input")).toContainText(
    "First untimed repeat at line 3 · Timing issues: missing timestamps");
  await expect(page.locator("#baseline-input")).toContainText(
    "First untimed repeat at line 3 · Timing issues: reversed timestamps");
  await expect(page.locator("#first-gap")).toBeVisible();
  await page.locator("#near").uncheck();
  await expect(details).not.toContainText("First untimed repeat");
  await expect(page.locator("#first-gap")).toBeHidden();
  for (const input of [missing,reversed]) {
    for (const near of [false,true]) {
      const flags = near ? ["--near"] : [];
      const result = spawnSync(process.execPath,["cli.js","--loops","--require-timing",...flags,"-"],
        {input,encoding:"utf8"});
      expect(result.status).toBe(near ? 2 : 0);
      expect(JSON.parse(result.stdout).session.firstUntimedRepeatLine).toBe(near ? 3 : null);
    }
  }
});

test("selected loop locates the untimed call when two loops share a line", async ({page}) => {
  await page.setViewportSize({width:320,height:700});
  await open(page,"looplens.html");
  const content = ["a","a","b","b"].map(path => ({type:"tool_use",name:"Read",input:{path}}));
  await upload(page,"\n" + JSON.stringify({type:"assistant",message:{content}}));
  const estimate = page.locator("#loop-estimate");
  await expect(estimate).toContainText("First untimed repeat at line 2 (call 2)");
  await page.locator("#list button").last().click();
  await expect(estimate).toContainText("First untimed repeat at line 2 (call 4)");
  await page.locator("#language").click();
  await expect(estimate).toContainText("Première répétition non chronométrée à la ligne 2 (appel 4)");
  await page.locator("#first-gap").click();
  await expect(estimate).toContainText("ligne 2 (appel 2)");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("a replay lookup can reveal a near match alongside an unrelated exact loop", async ({page}) => {
  await open(page,"looplens.html");
  const output = [1,1,2,3].map((timeout,index) => ({
    type:"function_call",name:"Read",call_id:String(index),
    arguments:JSON.stringify({path:index < 2 ? "alpha" : "beta",timeout})
  }));
  await upload(page,JSON.stringify({object:"response",output:[...output,output[3]]}));
  await page.locator("#diagnostics summary").click();
  await page.locator("#find-original").click();
  const feedback = page.locator("#line-feedback");
  await expect(feedback).toHaveText("A near match contains call 4. Turn on Include near matches.");
  await expect(page.locator("#near")).not.toBeChecked();
  await expect(page.locator("#source-line")).toHaveValue("4");
  await page.locator("#language").click();
  await expect(feedback).toContainText("Activez « Inclure les appels similaires »");
  await page.locator("#lookup-near").press("Enter");
  await expect(page.locator("#near")).toBeChecked();
  await expect(page.locator("#list button[aria-pressed=true]")).toBeFocused();
  await expect(page.locator("#list button[aria-pressed=true]")).toContainText("Appels 3–4");
  await expect(feedback).toBeEmpty();
});

test("replay lookup describes the current original after a same-size session repair", async ({page}) => {
  await open(page,"looplens.html");
  const row = (await readFile("examples/openai-responses.jsonl","utf8")).trim().split("\n").at(-1);
  const broken = JSON.parse(row);
  broken.response.output[1].type = "";
  await upload(page,[JSON.stringify(broken),row,row].join("\n"));
  await expect(page.locator("#total")).toHaveText("3");
  await page.locator("#diagnostics summary").press("Enter");
  const jump = page.locator("#find-original");
  await expect(jump).toHaveAccessibleDescription("First duplicate at line 3 (original at line 2, call 1)");
  await page.locator("#language").click();
  await expect(jump).toHaveAccessibleDescription("Premier doublon à la ligne 3 (original à la ligne 2, appel 1)");
  await upload(page,[row,row,row].join("\n"));
  await expect(jump).toHaveAccessibleDescription("Premier doublon à la ligne 2 (original à la ligne 1, appel 1)");
  await upload(page,row);
  await expect(jump).toBeHidden();
  await expect(page.locator("#replay-location")).toBeEmpty();
});

test("source lookup follows the first replay to its original call on a shared line", async ({page}) => {
  await page.setViewportSize({width:320,height:720});
  await open(page,"looplens.html");
  await page.locator("#file").setInputFiles("examples/chat-replay.jsonl");
  await expect(page.locator("#total")).toHaveText("4");
  const input = page.locator("#source-line");
  const original = page.locator("#lookup-original");
  await input.fill("2");
  await input.press("Enter");
  await expect(original).toHaveAccessibleName("Look up the original call");
  await expect(original).toHaveAccessibleDescription(/line 2 .*original at line 1, call 3/);
  await input.fill("1");
  await expect(original).toBeHidden();
  await page.locator("#search").fill("config.json");
  await input.fill("2");
  await input.press("Enter");
  await page.locator("#language").click();
  await expect(original).toHaveAccessibleName("Rechercher l’appel initial");
  await expect(original).toHaveAccessibleDescription(/ligne 2 .*original à la ligne 1, appel 3/);
  expect(await page.locator("html").evaluate(root => root.scrollWidth)).toBe(320);
  await original.press("Enter");
  await expect(original).toBeHidden();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("3");
  await expect(page.locator("#lookup-unit")).toHaveValue("call");
  await expect(page.locator("#search")).toHaveValue("config.json");
  await page.locator("#lookup-clear").press("Enter");
  await expect(page.locator("#list button[aria-pressed=true]")).toBeFocused();
  await expect(page.locator("#detail")).toContainText("settings.json");
});

test("the original replay position selects the right loop on a shared line", async ({page}) => {
  await open(page,"looplens.html");
  const output = ["read","read","list","list"].map((name,index) => ({
    type:"function_call",name,call_id:String(index),arguments:"{}"
  }));
  const snapshot = items => JSON.stringify({object:"response",output:items});
  await upload(page,[snapshot(output),snapshot([output[2]])].join("\n"));
  await expect(page.locator("#session-input")).toContainText("First duplicate at line 2 (original at line 1, call 3)");
  await page.locator("#diagnostics summary").click();
  const jump = page.getByRole("button",{name:"Find the first duplicate’s original call"});
  await expect(jump).toHaveAccessibleDescription("First duplicate at line 2 (original at line 1, call 3)");
  await page.locator("#search").fill("read");
  await jump.press("Enter");
  const input = page.getByLabel("Call position");
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("3");
  await expect(page.locator("#line-feedback")).toContainText("Change the filters");
  await input.press("Escape");
  await expect(jump).toBeFocused();
  await expect(input).toHaveValue("");
  await expect(page.locator("#line-feedback")).toBeEmpty();
  await expect(page.locator("#search")).toHaveValue("read");
  await page.locator("#clear-filters").click();
  await jump.press("Enter");
  await expect(page.locator("#list button[aria-pressed=true]")).toContainText("Calls 3–4");
  await expect(page.locator("#list button[aria-pressed=true]")).toBeFocused();
  await upload(page,[snapshot([output[0]]),snapshot([output[0]])].join("\n"));
  await expect(page.locator("#total")).toHaveText("1");
  await jump.click();
  await expect(input).toBeFocused();
  await expect(input).toHaveAccessibleDescription("First duplicate at line 2 (original at line 1, call 1). The original call is outside any loop. LoopLens skips duplicate IDs when counting repeats.");
  await input.press("Escape");
  await expect(jump).toBeFocused();
  await jump.press("Enter");
  await input.fill("2");
  await input.press("Escape");
  await expect(input).toBeFocused();
  await upload(page,snapshot(output));
  await expect(page.locator("#total")).toHaveText("4");
  await expect(page.locator("#find-original")).toBeHidden();
});

test("replay guidance follows only the original call on a shared line", async ({page}) => {
  await page.setViewportSize({width:320,height:720});
  await open(page,"looplens.html");
  const output = ["read","list"].map((name,index) => ({
    type:"function_call",name,call_id:String(index),arguments:"{}"
  }));
  await upload(page,JSON.stringify({object:"response",output:[...output,output[1]]}));
  await expect(page.locator("#total")).toHaveText("2");
  await page.locator("#lookup-unit").selectOption("call");
  const input = page.locator("#source-line");
  await input.fill("2");
  await input.press("Enter");
  await expect(input).toHaveAccessibleDescription(/original at line 1, call 2.*duplicate IDs/);
  await page.locator("#language").click();
  await expect(input).toHaveAccessibleDescription(/original à la ligne 1, appel 2.*aucune boucle.*doublons/);
  await expect(page.locator("#lookup-near")).toBeHidden();
  await expect(page.locator("#lookup-clear")).toBeHidden();
  expect(await page.locator("html").evaluate(root => root.scrollWidth)).toBe(320);
  await input.fill("1");
  await input.press("Enter");
  await expect(input).toHaveAccessibleDescription("Aucune boucle ne contient cet appel.");
});

test("call position reaches a specific loop on a shared line across sorted pages", async ({page}) => {
  await page.setViewportSize({width:320,height:700});
  await open(page,"looplens.html");
  const content = Array.from({length:203},(_,i) => ({
    type:"tool_use",name:"Read",input:{path:"item-" + Math.floor(i/2)}
  }));
  await upload(page,JSON.stringify({type:"assistant",message:{content}}));
  await expect(page.locator("#total")).toHaveText("203");
  await page.getByLabel("Find loop by").selectOption("call");
  const input = page.getByLabel("Call position");
  const feedback = page.locator("#line-feedback");
  await input.fill("202");
  await input.press("Enter");
  const selected = page.locator("#list button[aria-pressed=true]");
  await expect(selected).toBeFocused();
  await expect(selected).toContainText("Calls 201–202");
  await page.locator("#sort").selectOption("tokens");
  await input.press("Enter");
  await expect(selected).toContainText("Calls 201–202");
  await page.locator("#search").fill("absent");
  await input.press("Enter");
  await expect(feedback).toContainText("Change the filters");
  await page.locator("#language").click();
  const french = page.getByLabel("Position de l’appel");
  await expect(french).toHaveValue("202");
  await expect(feedback).toContainText("Modifiez les filtres");
  await french.fill("203");
  await french.press("Enter");
  await expect(feedback).toHaveText("Aucune boucle ne contient cet appel.");
  await french.fill("204");
  await french.press("Enter");
  await expect(feedback).toContainText("en dehors de la session");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

const {checkDemoKeyboard} = require("./demo-keyboard");
const {parseSession} = require("./analyze");
const {test, expect} = require("@playwright/test");
const {AxeBuilder} = require("@axe-core/playwright");
const {cp,readFile} = require("node:fs/promises");
const {createServer} = require("node:http");
const {extname} = require("node:path");
const {pathToFileURL} = require("node:url");
const {once} = require("node:events");

const contentTypes = {
  ".html":"text/html; charset=utf-8", ".css":"text/css", ".png":"image/png", ".jsonl":"application/x-ndjson"
};
const files = new Set([
  "index.html", "fr.html", "guide.html", "guide-fr.html", "looplens.html",
  "styles.css", "images/overview.png", "images/mobile.png",
  "images/social.png", "images/social-fr.png", "examples/claude-code.jsonl", "examples/codex.jsonl", "examples/gemini-cli.jsonl",
  "examples/openai-chat.jsonl", "examples/chat-choices.jsonl", "examples/chat-replay.jsonl", "examples/openai-responses.jsonl", "examples/openai-realtime.jsonl", "examples/openai-shell.jsonl", "examples/openai-mcp.jsonl", "examples/anthropic-messages.jsonl", "examples/anthropic-mcp.jsonl", "examples/near-match.jsonl",
  "examples/multi-step.jsonl", "examples/malformed-recovery.jsonl", "examples/reversed-time.jsonl", "examples/mixed-timing.jsonl", "examples/copilot-sdk.jsonl", "examples/copilot-mcp.jsonl"
]);
let site;
let server;

test.beforeAll(async () => {
  server = createServer(async (request, response) => {
    const path = request.url.replace(/^\/(?:looplens\/)?/, "");
    const file = path || "index.html";
    if (!files.has(file)) return response.writeHead(404).end();
    try {
      const content = await readFile(`site-dist/${file}`);
      response.writeHead(200, {"Content-Type": contentTypes[extname(file)]}).end(content);
    } catch {
      response.writeHead(500).end();
    }
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  site = `http://127.0.0.1:${server.address().port}/looplens/`;
});

test.afterAll(async () => {
  const closed = once(server, "close");
  server.close();
  // Browsers can leave speculative connections open even after the last page closes.
  server.closeAllConnections();
  await closed;
});

test("published navigation, screenshots and translated guide work under a subpath", async ({page}) => {
  await page.setViewportSize({width: 320, height: 740});
  await page.goto(site);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page).toHaveTitle(/Find the loops/);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", {name: "Skip to content"})).toBeFocused();
  const mobileScreenshot = page.locator("#screenshots img").nth(1);
  await mobileScreenshot.scrollIntoViewIfNeeded();
  await expect.poll(() => mobileScreenshot.evaluate(img => img.naturalWidth)).toBe(390);
  expect(await page.locator("html").evaluate(root => root.scrollWidth)).toBe(320);

  await page.getByRole("link", {name: "Français"}).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  const question = page.getByText("Puis-je utiliser LoopLens hors ligne ?", {exact: true});
  await question.press("Enter");
  await expect(page.getByText(/sans compte ni clé API/)).toBeVisible();
  await page.getByRole("link", {name: "Lire le guide de prise en main"}).click();
  await expect(page.getByRole("heading", {name: "Analyser une session en local"})).toBeVisible();
  await page.getByRole("link", {name: "English"}).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", {name: "Run LoopLens from the command line"})).toBeVisible();
  const sample = await page.getByRole("link", {name:"Gemini CLI sample"}).getAttribute("href");
  expect((await page.request.get(site + sample)).ok()).toBe(true);
  const pendingDownload = page.waitForEvent("download");
  await page.getByRole("link", {name: "Claude Code sample"}).click();
  expect((await pendingDownload).suggestedFilename()).toBe("claude-code.jsonl");
});

test("the hosted French demo can import and inspect a log without fetching anything", async ({page}) => {
  await page.goto(site + "fr.html");
  await page.getByRole("link", {name: "Essayer la démo"}).click();
  const demo = page.frameLocator("iframe");
  await expect(demo.locator("html")).toHaveAttribute("lang", "fr");
  await demo.getByRole("button", {name: /Appels 19–33/}).click();
  await expect(demo.locator("#detail")).toContainText("npm test -- session");

  const requests = [];
  await page.route(/^https?:/, route => {
    requests.push(route.request().url());
    return route.abort();
  });
  const line = JSON.stringify({
    role: "assistant", content: [{type: "tool_use", name: "Read", input: {path: "synthetic.ts"}}]
  });
  await demo.locator("#file").setInputFiles({
    name: "synthetic.jsonl", mimeType: "application/json", buffer: Buffer.from(line + "\n" + line)
  });
  await expect(demo.locator("#repeats")).toHaveText("1");
  await expect(demo.locator("#detail")).toContainText("synthetic.ts");
  expect(requests).toEqual([]);
});

test("locales expose share metadata and pass automated accessibility checks", async ({page}) => {
  for (const language of ["en", "fr"]) {
    await page.goto(site + (language === "en" ? "" : "fr.html"));
    for (const format of ["Claude Code","Codex","Gemini CLI","OpenAI Chat Completions","OpenAI Responses","OpenAI Realtime","Anthropic Messages"]) {
      await expect(page.locator("#faq")).toContainText(format);
    }
    const image = language === "en" ? "social.png" : "social-fr.png";
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", new RegExp(`/${image.replace(".", "\\.")}$`));
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
    expect((await page.request.get(site + "images/" + image)).ok()).toBe(true);
    const results = await new AxeBuilder({page}).exclude("iframe").analyze();
    expect(results.violations.map(rule => ({id: rule.id, targets: rule.nodes.map(node => node.target)})), language)
      .toEqual([]);
  }
});

test("both guides remain readable and accessible at narrow widths", async ({page}) => {
  await page.setViewportSize({width:320, height:700});
  for (const guide of ["guide.html","guide-fr.html"]) {
    await page.goto(site + guide);
    for (const selector of ["html","pre"]) {
      const overflow = await page.locator(selector).evaluateAll(nodes => Math.max(...nodes.map(node => node.scrollWidth - node.clientWidth)));
      expect(overflow, guide + " " + selector).toBeLessThanOrEqual(0);
    }
    for (const id of ["formats","examples","exit-codes"]) {
      await page.locator(`.guide-links a[href="#${id}"]`).click();
      await expect(page.locator("h3#" + id)).toBeInViewport();
    }
    const samples = await page.locator("a[download]").evaluateAll(links => links.map(link => link.href));
    const examples = [...files].filter(file => file.endsWith(".jsonl"));
    expect(samples.sort()).toEqual(examples.map(file => site + file).sort());
    for (const file of examples) {
      const response = await page.request.get(site + file);
      expect(response.status(),file).toBe(200);
      expect(response.headers()["content-type"],file).toBe("application/x-ndjson");
      expect(await response.body(),file).toEqual(await readFile(file));
    }
    const results = await new AxeBuilder({page}).analyze();
    expect(results.violations.map(rule => ({id:rule.id, targets:rule.nodes.map(node => node.target)})), guide)
      .toEqual([]);
  }
});

test("an extracted static site opens directly from disk with no HTTP requests", async ({page}, testInfo) => {
  const directory = testInfo.outputPath("LoopLens site");
  await cp("site-dist",directory,{recursive:true});
  const requests = [];
  await page.route(/^https?:/, route => {
    requests.push(route.request().url());
    return route.abort();
  });
  await page.goto(pathToFileURL(directory + "/index.html").href);
  await page.getByRole("link",{name:"Français"}).click();
  await expect(page.locator("html")).toHaveAttribute("lang","fr");
  await page.getByRole("link",{name:"Essayer la démo"}).click();
  const demo = page.frameLocator("iframe");
  await expect(demo.locator("html")).toHaveAttribute("lang","fr");
  await expect(demo.locator("#repeats")).toHaveText("19");
  await page.getByRole("link",{name:"Lire le guide de prise en main"}).click();
  await expect(page.locator("#cli pre")).toContainText(["node cli.js","node cli.js --loops"]);
  await page.getByRole("link",{name:"Ouvrir la démo",exact:true}).click();
  await expect(page.locator("html")).toHaveAttribute("lang","fr");
  await expect(page.locator("#total")).toHaveText("80");
  expect(requests).toEqual([]);
});

test("Escape returns from a sample to its index entry, including direct links", async ({page}) => {
  await page.setViewportSize({width:320,height:740});
  for (const guide of ["guide.html","guide-fr.html"]) {
    await page.goto(site + guide + "#near-match");
    await expect(page.locator("#near-match")).toBeFocused();
    await page.keyboard.press("Escape");
    const entry = page.locator('.sample-index a[href="#near-match"]');
    await expect(entry).toBeFocused();
    await expect(entry).toBeInViewport();
    await page.keyboard.press("Enter");
    await expect(page.locator("#near-match")).toBeFocused();
    const copilot = page.locator('.sample-index a[href="#copilot-mcp"]');
    await copilot.press("Enter");
    await expect(page.locator("#copilot-mcp")).toBeFocused();
    await expect(page.locator("#copilot-mcp")).toHaveAttribute("download", "copilot-mcp.jsonl");
    await page.keyboard.press("Escape");
    await expect(copilot).toBeFocused();
    await expect(copilot).toBeInViewport();
  }
});

test("starter log links keep the same download focused across languages", async ({page}) => {
  await page.setViewportSize({width:320,height:740});
  for (const sample of ["claude-code","codex","copilot-sdk","gemini-cli"]) {
    await page.goto(site + "guide.html#" + sample);
    const download = page.locator("#" + sample);
    await expect(download).toBeFocused();
    await expect(download).toBeInViewport();
    await page.locator("header .language").press("Enter");
    await expect(page).toHaveURL(site + "guide-fr.html#" + sample);
    await expect(download).toBeFocused();
    await expect(download).toBeInViewport();
    await expect(download).toHaveAttribute("download",sample + ".jsonl");
  }
});

test("both format FAQs link directly to localized sample downloads", async ({page}) => {
  for (const [home,guide] of [["index.html","guide.html"],["fr.html","guide-fr.html"]]) {
    await page.goto(site + home);
    const formatLink = page.locator('#faq a[href$="#formats"]');
    await formatLink.locator("xpath=ancestor::details/summary").click();
    await formatLink.click();
    await expect(page).toHaveURL(site + guide + "#formats");
    await expect(page.locator("#formats")).toBeInViewport();
    await page.goto(site + home);
    const link = page.locator('#faq a[href$="#examples"]');
    await link.locator("xpath=ancestor::details/summary").click();
    await link.click();
    await expect(page).toHaveURL(site + guide + "#examples");
    await expect(page.locator("#examples")).toBeInViewport();
    await expect(page.locator("#examples ~ p a[download]")).toHaveCount(19);
  }
});

test("guide navigation and release downloads resolve at the domain root and project path", async ({page}) => {
  const releases = "https://github.com/ChaimaaAouloul/looplens/releases";
  const download = releases + "/latest/download/looplens.html";
  const archive = releases + "/latest/download/looplens-site.zip";
  for (const base of [new URL("/",site).href,site]) {
    for (const [guide,home] of [["guide.html","index.html"],["guide-fr.html","fr.html"]]) {
      await page.goto(base + guide);
      const downloads = page.locator('#import a[href*="/releases/"]');
      await expect(downloads).toHaveCount(2);
      await expect(downloads.nth(0)).toHaveAttribute("href",download);
      await expect(downloads.nth(1)).toHaveAttribute("href",archive);
      const links = page.locator('a[href="' + home + '"]');
      await expect(links).toHaveCount(3);
      expect(await links.evaluateAll(items => items.map(item => item.href))).toEqual(Array(3).fill(base + home));
      await links.last().click();
      await expect(page).toHaveURL(base + home);
      await expect(page.locator("a.download")).toHaveAttribute("href",download);
      await expect(page.locator('a[href$="/releases"]')).toHaveAttribute("href",releases);
    }
  }
});

test("guide skip links move focus past navigation to the guide contents", async ({page}) => {
  for (const guide of ["guide.html","guide-fr.html"]) {
    await page.goto(site + guide);
    await page.keyboard.press("Tab");
    await expect(page.locator(".skip")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("main")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.locator('.guide-links a[href="#import"]')).toBeFocused();
  }
});

test("keyboard users can reach, open and close every FAQ in both languages", async ({page}) => {
  await page.setViewportSize({width:320,height:740});
  for (const home of ["index.html","fr.html"]) {
    await page.goto(site + home);
    await page.locator("#screenshots a").last().focus();
    const entries = page.locator("#faq details");
    await expect(entries).toHaveCount(6);
    for (const entry of await entries.all()) {
      const question = entry.locator("summary");
      const answer = entry.locator("p").first();
      await page.keyboard.press("Tab");
      await expect(question).toBeFocused();
      await expect(question).toBeInViewport();
      await expect(answer).toBeHidden();
      await page.keyboard.press("Enter");
      await expect(answer).toBeVisible();
      await page.keyboard.press("Space");
      await expect(answer).toBeHidden();
      await expect(question).toBeFocused();
    }
  }
});

test("sample filters match translated labels and filenames while retaining keyboard return", async ({page}) => {
  await page.setViewportSize({width:320,height:740});
  for (const [guide,label,empty] of [
    ["guide.html","REORDERED chat","No matching samples"],
    ["guide-fr.html","REORDONNES chat","Aucun exemple trouvé"]
  ]) {
    await page.goto(site + guide + "#examples");
    await page.locator(".sample-index summary").press("Enter");
    const query = page.getByRole("searchbox");
    const result = page.locator(".sample-index output");
    await query.fill(label);
    await expect(result).toHaveText("1 / 19");
    await expect(page.locator(".sample-index h4:visible")).toHaveCount(1);
    await query.press("Tab");
    const entry = page.locator('.sample-index a[href="#chat-replay"]');
    await expect(entry).toBeFocused();
    await entry.press("Enter");
    await expect(page.locator("#chat-replay")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(entry).toBeFocused();
    await expect(query).toHaveValue(label);
    await query.fill(" MCP ");
    await expect(result).toHaveText("3 / 19");
    await query.fill("near-match.jsonl");
    await expect(page.locator(".sample-index a:visible")).toHaveAttribute("href","#near-match");
    for (const path of ["examples/multi-step.jsonl", "./examples/multi-step.jsonl", ".\\examples\\multi-step.jsonl"]) {
      await query.fill(path);
      await expect(page.locator(".sample-index a:visible")).toHaveAttribute("href","#multi-step");
    }
    await query.press("Enter");
    await expect(page.locator("#multi-step")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(query).toHaveValue(".\\examples\\multi-step.jsonl");
    await query.fill("absent");
    await expect(result).toHaveText(empty);
    await query.press("Tab");
    const showAll = page.getByRole("button",{name:guide === "guide.html" ? "Show all samples" : "Afficher tous les exemples"});
    await expect(showAll).toBeFocused();
    await showAll.press("Enter");
    await expect(query).toBeFocused();
    await expect(query).toHaveValue("");
    await expect(showAll).toBeHidden();
    await expect(page.locator(".sample-index a:visible")).toHaveCount(19);
    await query.fill("absent");
    await page.locator("#codex").press("Escape");
    await expect(page.locator('.sample-index a[href="#codex"]')).toBeFocused();
    await expect(result).toHaveText("19 / 19");
  }
});

test("copied download paths find only the named sample and stay out of guide links", async ({page}) => {
  for (const [guide,translated] of [["guide.html","guide-fr.html"],["guide-fr.html","guide.html"]]) {
    await page.goto(site + guide + "#examples");
    await page.locator(".sample-index summary").press("Enter");
    const filter = page.getByRole("searchbox");
    const links = page.locator(".sample-index a:visible");
    const toggle = page.locator("header .language");
    for (const path of ["/Users/test/My Downloads/chat-replay.jsonl",
      "'/tmp/Logs #1/CHAT-REPLAY.JSONL'", '"C:\\My Downloads\\chat-replay.jsonl"']) {
      await filter.fill(path);
      await expect(links).toHaveAttribute("href","#chat-replay");
      await expect(toggle).toHaveAttribute("href",translated + "#chat-replay");
      await expect(page).toHaveURL(site + guide + "#examples");
    }
    await filter.press("Enter");
    await expect(page.locator("#chat-replay")).toBeFocused();
    await expect(page).toHaveURL(site + guide + "#chat-replay");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(filter).toHaveValue('"C:\\My Downloads\\chat-replay.jsonl"');
    await filter.fill("/Downloads/replay.jsonl");
    await expect(links).toHaveCount(0);
    await filter.fill("codex examples/chat-replay.jsonl");
    await expect(links).toHaveCount(0);
  }
});

test("Escape from any sample entry selects the filter for a new search", async ({page}) => {
  for (const guide of ["guide.html","guide-fr.html"]) {
    await page.goto(site + guide + "#examples");
    await page.locator(".sample-index summary").press("Enter");
    const query = page.getByRole("searchbox");
    const last = page.locator(".sample-index a").last();
    await expect(last).toHaveAttribute("aria-keyshortcuts","Escape");
    await last.press("Escape");
    await expect(query).toBeFocused();
    await query.fill("chat-replay.jsonl");
    await query.press("Enter");
    await expect(page.locator("#chat-replay")).toBeFocused();
    await page.keyboard.press("Escape");
    const entry = page.locator('.sample-index a[href="#chat-replay"]');
    await expect(entry).toBeFocused();
    await entry.press("Shift+Escape");
    await expect(entry).toBeFocused();
    await entry.press("Escape");
    await expect(query).toBeFocused();
    await expect(query).toHaveValue("chat-replay.jsonl");
    await page.keyboard.type("codex");
    await expect(query).toHaveValue("codex");
    await expect(page.locator(".sample-index a:visible")).toHaveAttribute("href","#codex");
    await expect(page).toHaveURL(/#chat-replay$/);
  }
});

test("Enter in the sample filter navigates only for a single match", async ({page}) => {
  await page.setViewportSize({width:320,height:740});
  for (const guide of ["guide.html","guide-fr.html"]) {
    await page.goto(site + guide + "#examples");
    await page.locator(".sample-index summary").press("Enter");
    const query = page.getByRole("searchbox");
    await expect(query).toHaveAccessibleDescription(/Enter|Entrée/);
    for (const value of ["MCP","absent"]) {
      await query.fill(value);
      await query.press("Enter");
      await expect(query).toBeFocused();
      await expect(page).toHaveURL(site + guide + "#examples");
    }
    await query.fill("copilot-mcp.jsonl");
    await query.dispatchEvent("keydown",{key:"Enter",isComposing:true});
    await expect(query).toBeFocused();
    await query.press("Enter");
    await expect(page).toHaveURL(site + guide + "#copilot-mcp");
    await expect(page.locator("#copilot-mcp")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator('.sample-index a[href="#copilot-mcp"]')).toBeFocused();
    await expect(query).toHaveValue("copilot-mcp.jsonl");
  }
});

test("a unique sample search targets the translated download without sharing the query", async ({page}) => {
  await page.setViewportSize({width:320,height:740});
  const toggle = page.locator("header .language");
  for (const [guide,translated,term] of [
    ["guide.html","guide-fr.html","reordered"],
    ["guide-fr.html","guide.html","reordonnes"]
  ]) {
    await page.goto(site + guide + "#codex");
    await page.locator("#codex").press("Escape");
    const query = page.getByRole("searchbox");
    await query.fill(term);
    await expect(toggle).toHaveAttribute("href",translated + "#chat-replay");
    const summary = page.locator(".sample-index summary");
    await summary.press("Enter");
    await expect(toggle).toHaveAttribute("href",translated + "#codex");
    await summary.press("Enter");
    await expect(toggle).toHaveAttribute("href",translated + "#chat-replay");
    for (const value of ["MCP","no results",""]) {
      await query.fill(value);
      await expect(toggle).toHaveAttribute("href",translated + "#codex");
    }
    await query.fill(term);
    await toggle.press("Enter");
    await expect(page).toHaveURL(site + translated + "#chat-replay");
    await expect(page.locator("#chat-replay")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator('.sample-index a[href="#chat-replay"]')).toBeFocused();
    await expect(query).toHaveValue("");
  }
});

test("refocusing a sample search after Back restores its translated target", async ({page}) => {
  const query = page.getByRole("searchbox");
  const toggle = page.locator("header .language");
  for (const [guide,translated] of [["guide.html","guide-fr.html"],["guide-fr.html","guide.html"]]) {
    await page.goto(site + guide + "#codex");
    await page.locator("#codex").press("Escape");
    await query.fill("chat-replay.jsonl");
    await query.press("Enter");
    await expect(page.locator("#chat-replay")).toBeFocused();
    await page.goBack();
    await expect(toggle).toHaveAttribute("href",translated + "#codex");
    await query.focus();
    await expect(query).toHaveValue("chat-replay.jsonl");
    await expect(toggle).toHaveAttribute("href",translated + "#chat-replay");
    await expect(page).toHaveURL(site + guide + "#codex");
  }
});

test("source searches find all matching samples in both guides", async ({page}) => {
  const samples = new Map();
  for (const file of files) {
    if (!file.endsWith(".jsonl")) continue;
    const {calls} = parseSession(await readFile(file,"utf8"));
    // Realtime events share the Responses parser but have their own export format.
    const source = file.endsWith("openai-realtime.jsonl") ? "OpenAI Realtime" : calls[0].source;
    if (!samples.has(source)) samples.set(source,[]);
    samples.get(source).push("#" + file.slice("examples/".length,-".jsonl".length));
  }
  for (const guide of ["guide.html","guide-fr.html"]) {
    await page.goto(site + guide + "#examples");
    await page.locator(".sample-index summary").press("Enter");
    for (const [source,expected] of samples) {
      await page.getByRole("searchbox").fill(source);
      const matches = await page.locator(".sample-index a:visible").evaluateAll(links => links.map(a => a.hash));
      expect(matches.sort(),source).toEqual(expected.slice().sort());
    }
  }
});

test("sample index links have 44px touch targets and reflow with doubled text", async ({page}) => {
  for (const guide of ["guide.html","guide-fr.html"]) {
    await page.setViewportSize({width:1280,height:800});
    await page.goto(site + guide + "#examples");
    await page.locator(".sample-index summary").press("Enter");
    const headings = await page.locator(".sample-index h4").evaluateAll(nodes => nodes.map(h => h.offsetTop));
    expect(new Set(headings).size).toBe(1);
    await page.setViewportSize({width:320,height:740});
    const links = page.locator(".sample-index a");
    await expect(links.first()).toBeVisible();
    expect(await links.evaluateAll(nodes => Math.min(...nodes.map(a => a.offsetHeight)))).toBeGreaterThanOrEqual(44);
    await page.addStyleTag({content:"html { font-size: 200%; }"});
    expect(await page.locator("html").evaluate(root => root.scrollWidth)).toBe(320);
    expect(await links.evaluateAll(nodes => nodes.every(a => a.scrollWidth <= a.clientWidth))).toBe(true);
    await page.getByRole("searchbox").fill("absent");
    const reset = page.locator(".sample-filter button");
    await expect(reset).toBeVisible();
    expect(await reset.evaluate(button => button.offsetHeight)).toBeGreaterThanOrEqual(44);
    expect(await page.locator("html").evaluate(root => root.scrollWidth)).toBe(320);
  }
});

test("guide language links stay on screen at 320px with doubled text", async ({page}) => {
  await page.setViewportSize({width:320,height:740});
  await page.goto(site + "guide.html");
  for (const language of ["fr","en"]) {
    await page.addStyleTag({content:"html { font-size: 200%; }"});
    await expect(page.locator("body")).toHaveCSS("font-size","32px");
    const link = page.locator("header .language");
    await expect(link).toBeInViewport({ratio:1});
    expect(await page.locator("html").evaluate(root => root.scrollWidth)).toBe(320);
    await link.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("lang",language);
  }
});

test("printed guide commands wrap inside the printable column in both languages", async ({page}) => {
  await page.emulateMedia({media:"print"});
  await page.setViewportSize({width:600,height:850});
  for (const guide of ["guide.html","guide-fr.html"]) {
    await page.goto(site + guide);
    await expect(page.locator("body")).toHaveCSS("background-color","rgb(255, 255, 255)");
    const blocks = page.locator("#cli pre");
    await expect(blocks.first()).toBeVisible();
    const clipped = await blocks.evaluateAll(nodes => nodes.filter(node =>
      node.scrollWidth > node.clientWidth || node.scrollHeight > node.clientHeight ||
      node.getBoundingClientRect().right > 600
    ).map(node => node.textContent));
    expect(clipped,guide).toEqual([]);
    await expect(blocks.first()).toHaveCSS("break-inside","avoid");
  }
});

test("landing headings fit 320px with doubled text in both languages", async ({page}) => {
  await page.setViewportSize({width:320,height:740});
  for (const home of ["index.html","fr.html"]) {
    await page.goto(site + home);
    await page.addStyleTag({content:"html { font-size: 200%; }"});
    const overflowing = await page.locator("main :is(h1,h2,h3)").evaluateAll(headings =>
      headings.filter(node => node.scrollWidth > node.clientWidth).map(node => node.textContent)
    );
    expect(overflowing,home).toEqual([]);
    expect(await page.locator("html").evaluate(root => root.scrollWidth)).toBe(320);
  }
});

test.describe("static guides", () => {
  test.use({javaScriptEnabled:false});

  test("guide menus move keyboard focus without JavaScript", async ({page}) => {
    await page.setViewportSize({width:320,height:740});
    for (const guide of ["guide.html","guide-fr.html"]) {
      await page.goto(site + guide);
      for (const id of ["import","formats","examples","interpret","keyboard","cli","exit-codes"]) {
        await page.locator(`.guide-links a[href="#${id}"]`).press("Enter");
        await expect(page.locator("#" + id)).toBeFocused();
        await expect(page.locator("#" + id)).toBeInViewport();
      }
    }
  });

  test("the sample index reaches each download without JavaScript", async ({page}) => {
    await page.setViewportSize({width:320,height:740});
    for (const guide of ["guide.html","guide-fr.html"]) {
      await page.goto(site + guide + "#examples");
      await page.locator(".sample-index summary").press("Enter");
      const examples = [...files].filter(file => file.endsWith(".jsonl"));
      await expect(page.locator(".sample-index a")).toHaveCount(examples.length);
      for (const file of examples) {
        const id = file.slice("examples/".length, -".jsonl".length);
        await page.locator(`.sample-index a[href="#${id}"]`).press("Enter");
        await expect(page.locator("#" + id)).toBeFocused();
        const download = page.locator(`a[download][href="${file}"]`);
        await expect(download).toBeFocused();
        await expect(download).toBeInViewport();
      }
    }
  });

  test("hosted samples match the source bytes without JavaScript", async ({page}) => {
    for (const guide of ["guide.html","guide-fr.html"]) {
      await page.goto(site + guide);
      const links = page.locator("a[download]");
      const examples = [...files].filter(file => file.endsWith(".jsonl"));
      await expect(links).toHaveCount(examples.length);
      for (const file of examples) {
        const link = page.locator('a[download][href="' + file + '"]');
        await expect(link).toBeVisible();
        const response = await page.request.get(new URL(file,page.url()).href);
        expect(response.ok()).toBe(true);
        expect(await response.body()).toEqual(await readFile(file));
      }
    }
  });
});

test("keyboard walkthroughs link directly to the matching demo", async ({page}) => {
  await page.setViewportSize({width:320,height:740});
  for (const [guide,home] of [["guide.html","index.html"],["guide-fr.html","fr.html"]]) {
    await page.goto(site + guide + "#keyboard");
    await page.locator("#keyboard a").press("Enter");
    await expect(page).toHaveURL(site + home + "#demo");
    await expect(page.locator("#demo")).toBeInViewport();
    await expect(page.locator("#demo")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.locator(".demo-bar a")).toBeFocused();
  }
});

test("Tab enters the translated demo and Enter skips to search", async ({page,browserName}) => {
  await page.setViewportSize({width:320,height:740});
  for (const [home, label] of [["index.html","Aller aux boucles détectées"],["fr.html","Skip to loop results"]]) {
    await page.goto(site + home + "#demo");
    await page.locator("header .language").press("Enter");
    await checkDemoKeyboard(page, browserName, label);
  }
});

test("Tab leaves the embedded demo and Enter opens the localized guide", async ({page}) => {
  for (const home of ["index.html","fr.html"]) {
    await page.goto(site + home);
    await page.locator("iframe").scrollIntoViewIfNeeded();
    const help = page.frameLocator("iframe").locator("#session-help summary");
    await help.focus();
    await expect(help).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.locator(".guide-link a")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(site + (home === "fr.html" ? "guide-fr.html" : "guide.html"));
  }
});

test("French navigation fits tablet screens with doubled text", async ({page}) => {
  await page.goto(site + "fr.html");
  await page.addStyleTag({content:"html { font-size: 200%; }"});
  for (const width of [761,768,820,1024]) {
    await page.setViewportSize({width,height:1024});
    for (const link of await page.locator("header nav a").all()) {
      await expect(link).toBeInViewport({ratio:1});
    }
    expect(await page.locator("html").evaluate(root => root.scrollWidth)).toBe(width);
  }
});

test("language links retain demo and guide sections across navigation", async ({page}) => {
  await page.setViewportSize({width:320,height:740});
  const toggle = page.locator("header .language");
  await page.goto(site + "index.html#demo");
  await toggle.press("Enter");
  await expect(page).toHaveURL(site + "fr.html#demo");
  await expect(page.locator("#demo")).toBeInViewport();
  await page.locator('a[href="#faq"]').click();
  await expect(toggle).toHaveAttribute("href","index.html#faq");
  await toggle.click();
  await expect(page.locator("#faq")).toBeInViewport();
  await expect(page.locator("#faq")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.locator("#faq summary").first()).toBeFocused();

  await page.goto(site + "guide-fr.html#formats");
  await toggle.click();
  await expect(page).toHaveURL(site + "guide.html#formats");
  await expect(page.locator("#formats")).toBeFocused();
  await page.locator('.guide-links a[href="#exit-codes"]').click();
  await expect(toggle).toHaveAttribute("href","guide-fr.html#exit-codes");
  await page.goBack();
  await expect(toggle).toHaveAttribute("href","guide-fr.html#formats");
  await page.goto(site + "guide.html#unknown");
  await expect(toggle).toHaveAttribute("href","guide-fr.html");
});

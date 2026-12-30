import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync} from "node:fs";
import "./build.mjs";

const output = "site-dist";
const pages = ["index.html", "fr.html", "guide.html", "guide-fr.html"];
const languageScript = readFileSync("site/language.js", "utf8");
const siteUrl = process.env.LOOPLENS_SITE_URL && new URL(process.env.LOOPLENS_SITE_URL);
if (siteUrl) {
  if (!["https:", "http:"].includes(siteUrl.protocol) || siteUrl.username ||
      siteUrl.password || siteUrl.search || siteUrl.hash) {
    throw new Error("LOOPLENS_SITE_URL must be an HTTP(S) site address with no credentials, query or fragment.");
  }
  if (!siteUrl.pathname.endsWith("/")) siteUrl.pathname += "/";
}

function absoluteUrl(path) {
  return new URL(path === "index.html" ? "./" : path, siteUrl).href.replaceAll("&", "&amp;");
}

function addSiteUrls(page, html) {
  const url = absoluteUrl(page);
  const tags = [`<link rel="canonical" href="${url}">`];
  if (html.includes('property="og:type"')) tags.push(`<meta property="og:url" content="${url}">`);
  return html
    .replace(/(rel="alternate" hreflang="[^"]+" href=")([^"]+)"/g, (_, prefix, target) =>
      prefix + absoluteUrl(target) + '"')
    .replace(/https:\/\/raw\.githubusercontent\.com\/ChaimaaAouloul\/looplens\/main\/docs\/(social(?:-fr)?\.png)/g,
      (_, image) => absoluteUrl(`images/${image}`))
    .replace("</head>", () => tags.join("\n") + "\n</head>");
}

// Chromium treats separate file URLs as different origins and ignores download.
function enableOfflineDownloads(html) {
  const links = html.replace(/href="examples\/([a-z0-9-]+\.jsonl)" download/g, (link, name) => {
    const bytes = readFileSync(`examples/${name}`, "base64");
    return `${link}="${name}" data-sample="${bytes}"`;
  });
  return links.replace("</body>", `<script>
if (location.protocol === "file:") {
  for (const link of document.querySelectorAll("a[data-sample]")) {
    link.href = "data:application/x-ndjson;base64," + link.dataset.sample;
  }
}
</script>
</body>`);
}

const staging = mkdtempSync(".site-dist-");
try {
  mkdirSync(`${staging}/images`, {recursive: true});
  mkdirSync(`${staging}/examples`);

  for (const page of pages) {
    let html = readFileSync(`site/${page}`, "utf8")
      .replace("</body>", () => `<script>\n${languageScript}</script>\n</body>`)
      .replaceAll("../looplens.html", "looplens.html")
      .replaceAll("../docs/", "images/")
      .replaceAll("../examples/", "examples/");
    if (page.startsWith("guide")) html = enableOfflineDownloads(html);
    writeFileSync(`${staging}/${page}`, siteUrl ? addSiteUrls(page, html) : html);
  }

  copyFileSync("site/styles.css", `${staging}/styles.css`);
  copyFileSync("looplens.html", `${staging}/looplens.html`);
  for (const image of ["overview.png", "mobile.png", "social.png", "social-fr.png"]) {
    copyFileSync(`docs/${image}`, `${staging}/images/${image}`);
  }
  for (const sample of ["claude-code.jsonl", "codex.jsonl", "gemini-cli.jsonl", "openai-chat.jsonl", "chat-choices.jsonl", "chat-replay.jsonl", "openai-responses.jsonl", "openai-realtime.jsonl", "openai-shell.jsonl", "openai-mcp.jsonl", "anthropic-messages.jsonl", "anthropic-mcp.jsonl", "near-match.jsonl", "multi-step.jsonl", "malformed-recovery.jsonl", "reversed-time.jsonl", "mixed-timing.jsonl", "copilot-sdk.jsonl", "copilot-mcp.jsonl"]) {
    copyFileSync(`examples/${sample}`, `${staging}/examples/${sample}`);
  }

  rmSync(output, {recursive: true, force: true});
  renameSync(staging, output);
} finally {
  rmSync(staging, {recursive: true, force: true});
}

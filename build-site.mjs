import {copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import "./build.mjs";

const output = "site-dist";
const pages = ["index.html", "fr.html", "guide.html", "guide-fr.html"];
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
    .replace("</head>", tags.join("\n") + "\n</head>");
}

rmSync(output, {recursive: true, force: true});
mkdirSync(`${output}/images`, {recursive: true});
mkdirSync(`${output}/examples`);

for (const page of pages) {
  const html = readFileSync(`site/${page}`, "utf8")
    .replaceAll("../looplens.html", "looplens.html")
    .replaceAll("../docs/", "images/")
    .replaceAll("../examples/", "examples/");
  writeFileSync(`${output}/${page}`, siteUrl ? addSiteUrls(page, html) : html);
}

copyFileSync("site/styles.css", `${output}/styles.css`);
copyFileSync("looplens.html", `${output}/looplens.html`);
for (const image of ["overview.png", "mobile.png", "social.png", "social-fr.png"]) {
  copyFileSync(`docs/${image}`, `${output}/images/${image}`);
}
for (const sample of ["claude-code.jsonl", "codex.jsonl", "gemini-cli.jsonl", "openai-responses.jsonl"]) {
  copyFileSync(`examples/${sample}`, `${output}/examples/${sample}`);
}

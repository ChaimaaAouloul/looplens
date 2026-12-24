import {copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import "./build.mjs";

const output = "site-dist";
const pages = ["index.html", "fr.html", "guide.html", "guide-fr.html"];

rmSync(output, {recursive: true, force: true});
mkdirSync(`${output}/images`, {recursive: true});

for (const page of pages) {
  const html = readFileSync(`site/${page}`, "utf8")
    .replaceAll("../looplens.html", "looplens.html")
    .replaceAll("../docs/", "images/");
  writeFileSync(`${output}/${page}`, html);
}

copyFileSync("site/styles.css", `${output}/styles.css`);
copyFileSync("looplens.html", `${output}/looplens.html`);
for (const image of ["overview.png", "mobile.png"]) {
  copyFileSync(`docs/${image}`, `${output}/images/${image}`);
}

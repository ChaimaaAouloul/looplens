import {readFileSync, writeFileSync} from "node:fs";

const html = readFileSync("index.html", "utf8").replace(
  /<script src="(\w+\.js)"><\/script>/g,
  (_, file) => "<script>\n" + readFileSync(file, "utf8") + "\n</script>"
);
if (process.argv[2] === "--check") {
  const assets = process.argv.slice(3);
  if (!assets.length) throw new Error("Specify a portable HTML file to check.");
  for (const asset of assets) {
    if (!readFileSync(asset).equals(Buffer.from(html))) {
      throw new Error(asset + " differs from the current LoopLens sources.");
    }
  }
} else {
  writeFileSync("looplens.html", html);
}

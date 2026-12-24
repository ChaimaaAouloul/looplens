import {readFileSync, writeFileSync} from "node:fs";

const html = readFileSync("index.html", "utf8").replace(
  /<script src="(\w+\.js)"><\/script>/g,
  (_, file) => "<script>\n" + readFileSync(file, "utf8") + "\n</script>"
);
writeFileSync("looplens.html", html);

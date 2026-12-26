const { chromium, expect } = require("@playwright/test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { readdir, readFile } = require("node:fs/promises");
const { join, resolve } = require("node:path");
const { pathToFileURL } = require("node:url");

async function main() {
  if (process.argv.length !== 3) {
    throw new Error("Usage: node verify-package.js <extracted website directory>");
  }
  const root = resolve(process.argv[2]);
  const viewer = pathToFileURL(join(root, "looplens.html")).href;
  const names = (await readdir(join(root, "examples"))).filter(name => name.endsWith(".jsonl")).sort();
  const sourceNames = (await readdir("examples")).filter(name => name.endsWith(".jsonl")).sort();
  assert.ok(sourceNames.length, "Source examples are missing");
  assert.deepEqual(names, sourceNames, "Packaged examples differ from the source checkout");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const requests = [];
    await page.route(/^https?:/, route => {
      requests.push(route.request().url());
      return route.abort();
    });
    for (const [home, language] of [["index.html", "en"], ["fr.html", "fr"]]) {
      await page.goto(pathToFileURL(join(root, home)).href);
      const screenshots = page.locator("#screenshots img");
      await expect(screenshots).toHaveCount(2);
      for (const image of await screenshots.all()) {
        await image.scrollIntoViewIfNeeded();
        const dimensions = await image.evaluate(async img => {
          await img.decode();
          return {
            src: img.src,
            actual: [img.naturalWidth, img.naturalHeight],
            declared: [Number(img.getAttribute("width")), Number(img.getAttribute("height"))]
          };
        });
        assert.deepEqual(dimensions.actual, dimensions.declared, dimensions.src);
      }
      await page.locator("iframe").scrollIntoViewIfNeeded();
      const demo = page.frameLocator("iframe");
      await expect(demo.locator("html")).toHaveAttribute("lang", language);
      await expect(demo.locator("#total")).toHaveText("80");
      await demo.locator("#file").setInputFiles(join(root, "examples", "copilot-sdk.jsonl"));
      await expect(demo.locator("#total")).toHaveText("4");
      await expect(demo.locator("#repeats")).toHaveText("2");
      console.log(home + " embedded demo imported the Copilot sample offline");
    }
    for (const guide of ["guide.html", "guide-fr.html"]) {
      await page.goto(pathToFileURL(join(root, guide)).href);
      const links = await page.locator('a[download][href^="examples/"]').evaluateAll(
        nodes => nodes.map(node => node.href.split("/").pop()).sort()
      );
      assert.deepEqual(links, names);
    }
    await page.goto(viewer);
    for (const name of names) {
      const sample = join(root, "examples", name);
      const original = await readFile(join("examples", name));
      assert.deepEqual(await readFile(sample), original);
      await page.locator("#file").setInputFiles(sample);
      await expect(page.locator("#reset")).toBeVisible();
      for (const near of [false, true]) {
        await page.locator("#near").setChecked(near);
        const args = ["cli.js", "--loops", ...(near ? ["--near"] : []), sample];
        const expected = execFileSync(process.execPath, args);
        const pending = page.waitForEvent("download");
        await page.locator("#save-loops").click();
        const actual = await readFile(await (await pending).path());
        assert.deepEqual(actual, expected, name + (near ? " near" : " exact"));
      }
      await page.locator("#reset").click();
      console.log(name + " exact and near reports match CLI");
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

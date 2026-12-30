const {expect} = require("@playwright/test");

async function checkMcpReplay(page, sample) {
  await page.locator("#file").setInputFiles(sample);
  await page.locator("#diagnostics summary").click();
  const input = page.locator("#session-input");
  const jump = page.locator("#find-original");
  await expect(input).toContainText("First duplicate at line 3 (original at line 2, call 1)");
  await page.goto(page.url() + "#fr");
  await expect(input).toContainText("Premier doublon à la ligne 3 (original à la ligne 2, appel 1)");
  await expect(jump).toHaveAccessibleName("Retrouver l’appel initial du premier doublon");
  await jump.click();
  await expect(page.locator('#list [aria-pressed="true"]')).toBeFocused();
  await page.goBack();
  await expect(input).toContainText("First duplicate at line 3");
  await page.goForward();
  await expect(input).toContainText("Premier doublon à la ligne 3");
  await expect(jump).toBeVisible();
}

async function checkCopilotAliases(page, sample) {
  const french = await page.locator("html").getAttribute("lang") === "fr";
  const trace = page.locator(".alias-match");
  await page.locator("#file").setInputFiles(sample);
  await expect(page.locator("#total")).toHaveText("3");
  for (const near of [false,true]) {
    await page.locator("#near").setChecked(near);
    for (const name of ["workspace.view","workspace","WORKSPACE_VIEW","legacy_view"]) {
      await page.locator("#search").fill(name);
      await expect(page.locator("#list button")).toHaveCount(1);
      await expect(page.locator("#detail")).toContainText("workspace.view");
      if (name === "workspace.view") {
        await expect(trace).toHaveCount(0);
        continue;
      }
      const pass = name === "legacy_view" ? 1 : 2;
      const label = french ? "Alias trouvé à la ligne " + pass + " · Passage " :
        "Matching alias at line " + pass + " · Pass ";
      const logged = pass === 1 ? "legacy_view" : "workspace_view";
      await expect(trace).toHaveText(label + pass + " · " + logged);
    }
    await page.locator("#search").fill("archive_view");
    await expect(page.locator("#list button")).toHaveCount(0);
  }
}

module.exports = {checkMcpReplay, checkCopilotAliases};

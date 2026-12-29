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

module.exports = {checkMcpReplay};

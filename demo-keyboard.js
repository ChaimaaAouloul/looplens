const {expect} = require("@playwright/test");

async function checkDemoKeyboard(page, browserName, label) {
  // The URL can change before the browser focuses the fragment target.
  await expect(page.locator("#demo")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.locator(".demo-bar a")).toBeFocused();
  const demo = page.frameLocator("iframe");
  const skip = demo.getByRole("button",{name:label});
  await expect(skip).toBeAttached();
  await page.keyboard.press("Tab");
  if (browserName === "firefox") {
    // Firefox stops on the frame before entering its tab order.
    await expect(page.locator("iframe")).toBeFocused();
    await page.keyboard.press("Tab");
  }
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  const search = demo.locator("#search");
  await expect(search).toBeFocused();
  await expect(search).toBeInViewport();
  await page.keyboard.type("router");
  await page.keyboard.press("Enter");
  const selected = demo.locator('#list button[aria-pressed="true"]');
  await expect(selected).toBeFocused();
  await expect(selected).toBeInViewport();
  await expect(demo.locator("#detail")).toContainText("router");
  await page.keyboard.press("Enter");
  await expect(demo.locator("#detail")).toBeFocused();
  await expect(demo.locator("#detail")).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(selected).toBeFocused();
  await expect(selected).toBeInViewport();
  await expect(search).toHaveValue("router");
  await page.keyboard.press("Control+/");
  await expect(search).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(search).toHaveValue("");
}

module.exports = {checkDemoKeyboard};

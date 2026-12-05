import { expect, test } from "@playwright/test";

test("appearance preference changes the full workspace and fits common widths", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("preferences-button").click();
  await page.getByRole("button", { name: /Light/ }).click();

  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect.poll(() => page.locator(".topbar").evaluate(element => getComputedStyle(element).backgroundColor)).toBe("rgb(255, 255, 255)");
  await expect.poll(() => page.locator(".queue-panel").evaluate(element => getComputedStyle(element).backgroundColor)).toBe("rgb(255, 255, 255)");
  await expect.poll(() => page.locator(".detail-column").evaluate(element => getComputedStyle(element).backgroundColor)).toBe("rgb(255, 255, 255)");
  await expect.poll(() => page.locator(".overlay").evaluate(element => getComputedStyle(element).backgroundColor)).toBe("rgba(29, 41, 51, 0.38)");
  await page.locator(".drawer-head .icon-button").click();

  for (const width of [390, 768, 1280, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    for (const view of [0, 1, 2]) {
      await page.locator(".rail-button").nth(view).click();
      const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(pageWidth).toBeLessThanOrEqual(width);
    }

    await page.getByTestId("preferences-button").click();
    const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(pageWidth).toBeLessThanOrEqual(width);
    await page.locator(".drawer-head .icon-button").click();
  }
});

import { expect, test } from "@playwright/test";

test("walks through incident investigation and boundary test package", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("T1566.001")).toBeVisible();
  await page.getByRole("button", { name: /查看原始日志/ }).first().click();
  await expect(page.locator(".raw-json")).toContainText("ALERT-101");
  await expect(page.locator(".raw-json")).toContainText("softfail");
  await page.locator(".drawer-head .icon-button").click();
  await page.getByRole("button", { name: "重置演示" }).click();
  await page.getByRole("button", { name: /模拟新告警/ }).click();
  await page.getByRole("button", { name: /场景 B/ }).click();
  await expect(page.locator(".hypothesis h2")).toHaveText("编码 PowerShell 触发边界异常");
  await page.getByRole("button", { name: /效能分析/ }).click();
  await expect(page.getByRole("heading", { name: "研判效能与安全底线" })).toBeVisible();
});

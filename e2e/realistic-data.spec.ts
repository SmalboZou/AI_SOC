import { expect, test } from "@playwright/test";

test("uses source telemetry and evaluates the identity replay test package", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("观察到").first()).toBeVisible();
  await expect(page.getByText(/发件方身份校验没有通过/)).toBeVisible();
  await page.getByRole("button", { name: "原始告警流" }).click();
  await page.getByText("ALERT-102").click();
  await expect(page.locator(".raw-json")).toContainText("WINWORD.EXE");
  await page.locator(".drawer-head .icon-button").click();

  await page.getByRole("button", { name: /模拟新告警/ }).click();
  await page.getByRole("button", { name: /场景 D/ }).click();
  await expect(page.locator(".hypothesis h2")).toHaveText("身份认证超出记忆边界");
  await page.getByRole("button", { name: /查看原始日志 \[ALERT-LIVE-004-/ }).click();
  await expect(page.locator(".raw-json")).toContainText("BYPASSED_SESSION_REPLAY");
});

test("replaces saved cases from the previous evidence format", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("soc-demo-state", JSON.stringify({
      datasetVersion: 2,
      items: [{ id: "OLD-CASE", evidence: [{ tool: "old-format", input: "old", output: "old", conclusion: "old" }] }],
      memories: [],
      selectedId: "OLD-CASE",
    }));
  });

  await page.goto("/");
  await expect(page.locator(".evidence-card-head").first()).toContainText("邮件发件人认证");
  await expect(page.getByText(/发件方身份校验没有通过/)).toBeVisible();
});

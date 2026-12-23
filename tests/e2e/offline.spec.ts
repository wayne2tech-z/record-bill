import { expect, test } from "@playwright/test";
import { composer, openApp, rows, typeAmount } from "./helpers";

// The family will use it on the MRT and in lifts: after one online visit, the service worker
// must serve the whole app with no network, and entries made offline must survive a restart.
test("works offline after the first visit, and keeps what was recorded", async ({
  page,
  context,
}) => {
  test.slow();
  await openApp(page);
  // The service worker claims the page once its precache is done.
  await page.waitForFunction(
    () => navigator.serviceWorker.controller !== null,
    undefined,
    { timeout: 15_000 },
  );
  await page.reload();
  await expect(page.getByTestId("month-spent")).toBeVisible();

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("ion-tab-bar")).toBeVisible();

  await page.getByRole("button", { name: "记一笔" }).click();
  await expect(composer(page).getByRole("radio").first()).toBeVisible();
  await typeAmount(page, "8.5");
  await composer(page).getByRole("radio", { name: "餐饮" }).click();
  await composer(page).getByRole("button", { name: "记下" }).click();
  await expect(rows(page)).toHaveCount(1);

  // "Kill and reopen" while still offline.
  await page.reload();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText("RM 8.50");
  for (const tab of ["统计", "设置", "日历"]) {
    await page.getByRole("tab", { name: tab }).click();
    await expect(page.getByRole("tab", { name: tab })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  }
  await expect(page.getByTestId("calendar-list")).toContainText("RM 8.50");
  await context.setOffline(false);
});

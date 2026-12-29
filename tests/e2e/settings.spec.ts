import { expect, test } from "@playwright/test";
import { ensureGroup, logIn } from "./login";

test("表示名を変えると、再読み込みしても設定とカレンダーに出る", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await logIn(page);
  await ensureGroup(page);
  // 画面の幅ごとのテストは同じ利用者を並行して使うので、同じ名前にする。
  const newName = "設定で変えた名前";

  const menu = page.getByRole("navigation", { name: "メニュー" });
  await menu.getByRole("link", { name: "設定" }).click();
  await page.getByRole("link", { name: /表示名/ }).click();
  await expect(menu).toBeVisible({
    visible: testInfo.project.name === "desktop",
  });
  await page.getByLabel("表示名").fill(newName);
  await page.getByRole("button", { name: "保存" }).click();

  await expect(page.getByRole("status")).toHaveText("保存しました");
  const row = page.getByRole("link", { name: /表示名/ });
  await expect(row).toContainText(newName);
  await page.reload();
  await expect(row).toContainText(newName);
  await expect(page.getByText("保存しました")).toBeHidden();

  await menu.getByRole("link", { name: "カレンダー" }).click();
  await expect(page.getByText(newName)).toBeVisible();
  await page.reload();
  await expect(page.getByText(newName)).toBeVisible();
});

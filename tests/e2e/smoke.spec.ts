import { expect, test } from "@playwright/test";
import { logIn } from "./login";

const screens = [
  { path: "/", heading: "LifeLog" },
  { path: "/todos", heading: "ページが見つかりません" },
];

for (const { path, heading } of screens) {
  test(`${path} を直接開いて再読み込みしても画面が出る`, async ({ page }) => {
    await page.goto(path);
    await logIn(page);
    await page.reload();
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
  });
}

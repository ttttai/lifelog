import { expect, test } from "@playwright/test";
import { logIn } from "./login";

const screens = [
  // ログインした人にだけ出るもので確かめる。
  { path: "/", role: "button", name: "ログアウト" },
  { path: "/todos", role: "heading", name: "ページが見つかりません" },
] as const;

for (const { path, role, name } of screens) {
  test(`${path} を直接開いて再読み込みしても画面が出る`, async ({ page }) => {
    await page.goto(path);
    await logIn(page);
    await page.reload();
    await expect(page.getByRole(role, { name })).toBeVisible();
  });
}

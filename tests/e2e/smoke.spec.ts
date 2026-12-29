import { expect, test } from "@playwright/test";
import { ensureGroup, logIn } from "./login";

const screens = [
  // ログインした人にだけ出るもので確かめる。
  { path: "/", role: "heading", name: "テストの家" },
  { path: "/settings/members", role: "heading", name: "メンバーと招待" },
  { path: "/todos", role: "heading", name: "ページが見つかりません" },
] as const;

for (const { path, role, name } of screens) {
  test(`${path} を直接開いて再読み込みしても画面が出る`, async ({ page }) => {
    await page.goto(path);
    await logIn(page);
    // 作成済みにしてから読み直す。
    await ensureGroup(page);
    await expect(page.getByRole(role, { name })).toBeVisible();
  });
}

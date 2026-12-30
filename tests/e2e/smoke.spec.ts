import { expect, type Page, test } from "@playwright/test";
import { homeHeading } from "./home";
import { ensureGroup, logIn } from "./login";

const heading = (name: string) => (page: Page) =>
  page.getByRole("heading", { name });

const screens = [
  // ログインした人にだけ出るもので確かめる。
  { path: "/", find: homeHeading },
  { path: "/settings/members", find: heading("メンバーと招待") },
  { path: "/todos", find: heading("Todo") },
  { path: "/unknown", find: heading("ページが見つかりません") },
];

for (const { path, find } of screens) {
  test(`${path} を直接開いて再読み込みしても画面が出る`, async ({ page }) => {
    await page.goto(path);
    await logIn(page);
    // 作成済みにしてから読み直す。
    await ensureGroup(page);
    await expect(find(page)).toBeVisible();
  });
}

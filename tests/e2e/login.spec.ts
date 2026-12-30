import { expect, test } from "@playwright/test";
import { ensureGroup, logIn } from "./login";

test("ログインして、ログアウトするとログイン画面に戻る", async ({ page }) => {
  await page.goto("/");
  await logIn(page);
  await ensureGroup(page);
  await expect(page.getByRole("heading", { name: "テストの家" })).toBeVisible();

  await page.getByRole("link", { name: "設定" }).click();
  await page.getByRole("button", { name: "ログアウト" }).click();
  await expect(page.getByText("開発用のログイン")).toBeVisible();

  await page.reload();
  await expect(page.getByText("開発用のログイン")).toBeVisible();
});

test("深いURLを開いてログインしても、URLは変わらない", async ({ page }) => {
  await page.goto("/unknown/sample?from=test");
  await logIn(page);
  await expect(
    page.getByRole("heading", { name: "ページが見つかりません" }),
  ).toBeVisible();
  await expect(page).toHaveURL("/unknown/sample?from=test");

  await ensureGroup(page);
  await page.getByRole("link", { name: "カレンダーへ戻る" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { name: "テストの家" })).toBeVisible();
});

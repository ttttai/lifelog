import { expect, type Page } from "@playwright/test";

// 開いている画面で、開発用の利用者としてログインする。
export async function logIn(page: Page, email = "user1@example.com") {
  await page.getByRole("button", { name: email }).click();
  // ログインが終わる前に読み直すと、Cookieがないままになる。
  await expect(page.getByText("開発用のログイン")).toBeHidden();
}

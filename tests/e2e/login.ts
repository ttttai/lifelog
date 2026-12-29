import type { Page } from "@playwright/test";

// 開いている画面で、開発用の利用者としてログインする。
export async function logIn(page: Page, email = "user1@example.com") {
  await page.getByRole("button", { name: email }).click();
}

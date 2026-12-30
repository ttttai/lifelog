import { expect, type Page } from "@playwright/test";

// 開いている画面で、開発用の利用者としてログインする。
export async function logIn(page: Page, email = "user1@example.com") {
  await page.getByRole("button", { name: email }).click();
  // ログインが終わる前に読み直すと、Cookieがないままになる。
  await expect(page.getByText("開発用のログイン")).toBeHidden();
}

// ログイン後に呼ぶ。テストは同じDBを並行して使うので、作成済みでもよい。
export async function ensureGroup(page: Page) {
  const response = await page.request.post("/api/groups", {
    data: { name: "テストの家", displayName: "開発用" },
  });
  expect([201, 409]).toContain(response.status());
  await page.reload();
}

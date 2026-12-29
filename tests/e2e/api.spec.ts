import { expect, test } from "@playwright/test";

// ブラウザで直接開いても、画面のHTMLではなくAPIが応答する。
for (const path of ["/api", "/api/unknown"]) {
  test(`${path} を直接開くとJSONの404が返る`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    expect(await response?.json()).toEqual({ error: { code: "not_found" } });
  });
}

test("ローカルでは仮ログインすると自分の情報が返る", async ({ request }) => {
  const loggedIn = await request.post("/api/local-login", {
    data: { email: "user1@example.com" },
  });
  expect(loggedIn.status()).toBe(200);

  const me = await request.get("/api/me");
  expect(await me.json()).toMatchObject({
    user: { email: "user1@example.com" },
  });
});

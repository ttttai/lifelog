import { expect, test } from "@playwright/test";

// ブラウザで直接開いても、画面のHTMLではなくAPIが応答する。
for (const path of ["/api", "/api/unknown"]) {
  test(`${path} を直接開くとJSONの404が返る`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    expect(await response?.json()).toEqual({ error: { code: "not_found" } });
  });
}

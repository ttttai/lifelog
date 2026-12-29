import { expect, test } from "@playwright/test";

for (const path of ["/", "/todos"]) {
  test(`${path} を直接開いて再読み込みしても画面が出る`, async ({ page }) => {
    await page.goto(path);
    await page.reload();
    await expect(page.getByRole("heading", { name: "LifeLog" })).toBeVisible();
    await expect(
      page.getByText("APIとデータベースにつながりました"),
    ).toBeVisible();
  });
}

import { expect, test } from "@playwright/test";
import { logIn } from "./login";

test("グループを作ると、再読み込みしてもグループの画面が出る", async ({
  page,
}, testInfo) => {
  // グループは消せないので、画面の幅ごとに別の利用者を使う。
  const email =
    testInfo.project.name === "mobile"
      ? "user2@example.com"
      : "user3@example.com";
  await page.goto("/");
  await logIn(page, email);

  await page.getByRole("button", { name: "グループを作る" }).click();
  await expect(page.getByLabel("あなたの表示名")).toBeFocused();
  await expect(page.getByText("表示名を入力してください")).toBeVisible();

  await page.getByLabel("あなたの表示名").fill("たろう");
  await page.getByLabel("グループ名").fill("ふたりの家");
  await page.getByLabel("グループ名").press("Enter");

  await expect(page.getByRole("heading", { name: "相手を招待" })).toBeFocused();
  await page.getByRole("button", { name: "カレンダーへ進む" }).click();

  const heading = page.getByRole("heading", { name: "ふたりの家" });
  await expect(heading).toBeVisible();
  await expect(page.getByText("たろう")).toBeVisible();

  await page.reload();
  await expect(heading).toBeVisible();
});

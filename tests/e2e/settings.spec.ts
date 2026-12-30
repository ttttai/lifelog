import { expect, test } from "@playwright/test";
import { homeHeading } from "./home";
import { ensureGroup, logIn } from "./login";

test("表示名を変えると、再読み込みしても設定に出る", async ({ page }) => {
  const isWide = (page.viewportSize()?.width ?? 0) >= 768;
  await page.goto("/");
  await logIn(page);
  await ensureGroup(page);
  // 実行のたびに違う名前にして、保存済みの値と区別する。20文字以内。
  const newName = `設定-${Date.now().toString(36)}`;
  const storedName = async () => {
    const { group } = await (await page.request.get("/api/me")).json();
    const mine = group.members.find(
      (member: { id: string }) => member.id === group.myMemberId,
    );
    return mine.displayName;
  };
  expect(await storedName()).not.toBe(newName);

  const menu = page.getByRole("navigation", { name: "メニュー" });
  await menu.getByRole("link", { name: "設定" }).click();
  await page.getByRole("link", { name: /表示名/ }).click();
  await expect(page.getByRole("heading", { name: "表示名" })).toBeFocused();
  await expect(menu).toBeVisible({ visible: isWide });
  await page.getByLabel("表示名").fill(newName);
  // 確かめている間に消えないように、知らせの動きを止める。
  await page.addStyleTag({
    content: ".animate-notice { animation-play-state: paused !important }",
  });
  await page.getByRole("button", { name: "保存" }).click();

  await expect(page.getByRole("status")).toHaveText("保存しました");
  // 見える知らせは、メニューに隠れない。
  const card = page.locator(".animate-notice");
  await expect(card).toHaveText("保存しました");
  const cardBox = await card.boundingBox();
  const menuBox = await menu.boundingBox();
  const bottom = (cardBox?.y ?? 0) + (cardBox?.height ?? Number.NaN);
  expect(bottom).toBeLessThanOrEqual(
    isWide ? (page.viewportSize()?.height ?? 0) : (menuBox?.y ?? 0),
  );
  const row = page.getByRole("link", { name: /表示名/ });
  await expect(row).toContainText(newName);
  expect(await storedName()).toBe(newName);
  await page.reload();
  await expect(row).toContainText(newName);
  await expect(page.getByText("保存しました")).toBeHidden();

  await menu.getByRole("link", { name: "カレンダー" }).click();
  await expect(homeHeading(page)).toBeVisible();
  await menu.getByRole("link", { name: "設定" }).click();
  await expect(row).toContainText(newName);
});

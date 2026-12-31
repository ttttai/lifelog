import { expect, type Page, test } from "@playwright/test";
import { chooseCategory } from "./choose-category";
import { homeHeading } from "./home";
import { openCalendar } from "./open-calendar";

test.use({ timezoneId: "Asia/Tokyo" });

const NOW = "2027-01-14T03:00:00Z";
const NEW = "/transactions/new?kind=expense";
const amount = (page: Page) => page.getByLabel("金額", { exact: true });
const keypad = (page: Page) =>
  page.getByRole("group", { name: "金額のキーパッド" });
const key = (page: Page, name: string) =>
  keypad(page).getByRole("button", { name, exact: true });

/** 家計簿から追加の画面を開く。 */
async function openFromAccountBook(page: Page) {
  await openCalendar(page, NOW);
  await page.goto("/account-book");
  const add = page.getByRole("link", { name: "追加", exact: true });
  await expect(add).toBeVisible();
  return add;
}

test("PCでは、開いてそのまま金額を打て、キーパッドは出ない", async ({
  page,
}) => {
  await (await openFromAccountBook(page)).click();
  await expect(amount(page)).toBeFocused();
  await page.keyboard.type("1200");
  await expect(amount(page)).toHaveValue("1,200");
  await expect(keypad(page)).toBeHidden();
});

test.describe("指で操作する端末", () => {
  test.use({ hasTouch: true, isMobile: true });

  test("開いてすぐにキーパッドで打ち、カテゴリを選んで保存できる", async ({
    page,
  }) => {
    await (await openFromAccountBook(page)).tap();
    await expect(amount(page)).toBeFocused();
    for (const name of ["1", "2", "00", "5", "1文字消す"])
      await key(page, name).tap();
    await expect(amount(page)).toHaveValue("1,200");
    await chooseCategory(page, "食費");
    await key(page, "0").tap();
    await expect(amount(page)).toHaveValue("12,000");
    const saved = page.waitForResponse(
      (response) => response.request().method() === "POST",
    );
    await key(page, "保存").tap();
    const response = await saved;
    expect(response.ok()).toBe(true);
    const { id, amount: savedAmount } = await response.json();
    expect(savedAmount).toBe(12_000);
    await expect(homeHeading(page)).toBeVisible();

    // 編集の画面では、金額を押すまで出ない。
    await page.goto(`/transactions/${id}/edit`);
    await expect(amount(page)).toHaveValue("12,000");
    await expect(keypad(page)).toBeHidden();
    await amount(page).tap();
    await expect(keypad(page)).toBeVisible();
  });

  test("キーパッドは画面の下に収まり、一番下の欄までスクロールできる", async ({
    page,
  }) => {
    await openCalendar(page, NOW);
    for (const size of [
      { width: 320, height: 568 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(size);
      await page.goto(NEW);
      await expect(keypad(page)).toBeInViewport({ ratio: 1 });
      await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
      const [note, keys] = await Promise.all([
        page.getByLabel("メモ", { exact: true }).boundingBox(),
        keypad(page).boundingBox(),
      ]);
      if (!note || !keys) throw new Error("表示されていません");
      expect(note.y + note.height).toBeLessThan(keys.y);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        ),
      ).toBe(0);
    }
  });

  test("文字を200%にしても、キーの文字がキーに収まる", async ({ page }) => {
    await openCalendar(page, NOW);
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(NEW);
    await page.addStyleTag({ content: "html { font-size: 200% }" });
    await expect(keypad(page)).toBeVisible();
    const clipped = await keypad(page)
      .getByRole("button")
      .evaluateAll((keys) =>
        keys
          .filter(
            (each) =>
              each.scrollWidth > each.clientWidth ||
              each.scrollHeight > each.clientHeight,
          )
          .map((each) => each.textContent),
      );
    expect(clipped).toEqual([]);
  });
});

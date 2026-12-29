import { expect, type Page, test } from "@playwright/test";
import { makeGroupOfTwo } from "./group-of-two";
import { homeHeading } from "./home";

test.use({ timezoneId: "Asia/Tokyo" });

const NOW = "2027-01-14T03:00:00Z";
// 同じDBを使うほかのテストの月に出ないように、幅ごとに別の年を使う。
const inYear = (monthAndDay: string) =>
  `${test.info().project.name.startsWith("mobile") ? 2093 : 2094}-${monthAndDay}`;
const NEW = "/transactions/new";

const field = (page: Page, name: string) =>
  page.getByLabel(name, { exact: true });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const heading = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true });
const choice = (page: Page, group: string, name: string) =>
  page
    .getByRole("group", { name: group, exact: true })
    .getByRole("radio", { name, exact: true });
const share = (page: Page, name: string) =>
  page
    .getByRole("definition")
    .and(page.locator(`dt:text-is("${name}の負担") + dd`));

async function pickCategory(page: Page, name: string) {
  await page.getByRole("button", { name: /^カテゴリ: / }).click();
  await page.getByRole("dialog").getByRole("button", { name }).click();
  await expect(button(page, `カテゴリ: ${name}`)).toBeFocused();
}

// 保存の答えを待ち、保存されたものの編集画面を開き直す。
async function saveAndReopen(page: Page) {
  const saved = page.waitForResponse(
    (response) =>
      ["POST", "PUT"].includes(response.request().method()) &&
      response.url().includes("/transactions"),
  );
  await button(page, "保存").click();
  const response = await saved;
  expect(response.ok()).toBe(true);
  const { id } = await response.json();
  await expect(homeHeading(page)).toBeVisible();
  await page.goto(`/transactions/${id}/edit`);
  return id as string;
}

async function openAsTwo(page: Page, names: readonly [string, string]) {
  await page.clock.setFixedTime(new Date(NOW));
  const context = await page.context().browser()?.newContext();
  if (!context) throw new Error("ブラウザがありません");
  await makeGroupOfTwo(page, await context.newPage(), names);
  await context.close();
}

test("3つの分け方の支出を保存し、編集画面で同じ内容になり、削除できる", async ({
  page,
}) => {
  await openAsTwo(page, ["たろう", "はなこ"]);
  await page.goto(`/?month=${inYear("03")}&day=${inYear("03-11")}`);
  await page.getByRole("link", { name: "この日に追加" }).click();
  await page.getByRole("radio", { name: "支出" }).check();
  await expect(page.getByRole("radio", { name: "支出" })).toBeFocused();
  await expect(field(page, "日付")).toHaveValue(inYear("03-11"));

  // 途中を直しても、カーソルは打った数字の後に残る。
  await field(page, "金額").pressSequentially("501");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.type("00");
  await page.keyboard.press("Backspace");
  await expect(field(page, "金額")).toHaveValue("5,001");
  expect(
    await field(page, "金額").evaluate(
      (input) => (input as HTMLInputElement).selectionStart,
    ),
  ).toBe(4);
  await pickCategory(page, "食費");
  await expect(share(page, "たろう")).toHaveText("￥5,001");
  await field(page, "メモ").fill("記念日");

  // 続けて押しても、1件だけ作る。
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") posts.push(request.url());
  });
  const saved = page.waitForResponse(
    (response) => response.request().method() === "POST",
  );
  await button(page, "保存").dblclick();
  const { id } = await (await saved).json();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page).toHaveURL(
    `/?month=${inYear("03")}&day=${inYear("03-11")}`,
  );
  expect(posts).toHaveLength(1);

  await page.goto(`/transactions/${id}/edit`);
  await expect(heading(page, "支出を編集")).toBeVisible();
  await expect(field(page, "金額")).toHaveValue("5,001");
  await expect(field(page, "日付")).toHaveValue(inYear("03-11"));
  await expect(button(page, "カテゴリ: 食費")).toBeVisible();
  await expect(choice(page, "払った人", "たろう")).toBeChecked();
  await expect(choice(page, "負担の分け方", "一人")).toBeChecked();
  await expect(field(page, "メモ")).toHaveValue("記念日");

  await choice(page, "払った人", "はなこ").check();
  await choice(page, "負担の分け方", "割り勘").check();
  await expect(share(page, "たろう")).toHaveText("￥2,500");
  await saveAndReopen(page);
  await expect(choice(page, "払った人", "はなこ")).toBeChecked();
  await expect(choice(page, "負担の分け方", "割り勘")).toBeChecked();
  await expect(share(page, "はなこ")).toHaveText("￥2,501");

  await choice(page, "負担の分け方", "カスタム").check();
  await field(page, "はなこの負担").fill("２０００円");
  await expect(field(page, "はなこの負担")).toHaveValue("2,000");
  await expect(field(page, "たろうの負担")).toHaveValue("3,001");
  await saveAndReopen(page);
  await expect(choice(page, "負担の分け方", "カスタム")).toBeChecked();
  await expect(field(page, "たろうの負担")).toHaveValue("3,001");
  await expect(field(page, "はなこの負担")).toHaveValue("2,000");

  await button(page, "支出を削除").click();
  await button(page, "削除する").click();
  await expect(homeHeading(page)).toBeVisible();
  await page.goto(`/transactions/${id}/edit`);
  await expect(page.getByRole("alert")).toHaveText(
    "この記録は削除されています",
  );
});

test("収入を保存し、編集画面で同じ内容になる", async ({ page }) => {
  await openAsTwo(page, ["たろう", "はなこ"]);
  await page.goto(`${NEW}?kind=income&day=${inYear("04-25")}`);
  await field(page, "金額").fill("260000");
  await pickCategory(page, "給与");
  await choice(page, "受け取った人", "はなこ").check();
  await saveAndReopen(page);

  await expect(heading(page, "収入を編集")).toBeVisible();
  await expect(field(page, "金額")).toHaveValue("260,000");
  await expect(field(page, "日付")).toHaveValue(inYear("04-25"));
  await expect(button(page, "カテゴリ: 給与")).toBeVisible();
  await expect(choice(page, "受け取った人", "はなこ")).toBeChecked();
  await expect(page.getByRole("group", { name: "負担の分け方" })).toBeHidden();

  await button(page, "収入を削除").click();
  await button(page, "削除する").click();
  await expect(homeHeading(page)).toBeVisible();
});

test("幅320pxで、長い名前と大きな金額でも、はみ出さず重ならない", async ({
  page,
}) => {
  await openAsTwo(page, ["あ".repeat(20), "W".repeat(20)]);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(NEW);
  await field(page, "金額").fill("99999999");
  await field(page, "メモ").fill("W".repeat(300));

  for (const method of ["一人", "割り勘", "カスタム"]) {
    await choice(page, "負担の分け方", method).check();
    if (method === "カスタム") {
      await field(page, `${"W".repeat(20)}の負担`).fill("99999999");
    }
    const { width, clipped, boxes } = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      // 種類と分け方の名前、金額は、省略されずに読める。
      clipped: [
        ...document.querySelectorAll<HTMLElement>(
          "fieldset .truncate, form input:not([type=radio], [type=date])",
        ),
      ]
        .filter((element) => element.scrollWidth > element.clientWidth)
        .map((element) => element.textContent),
      boxes: [
        ...document.querySelectorAll(
          "dt, dd, form label:not(fieldset *) > input, form label:not(fieldset *):not(:has(input)), form div > input",
        ),
      ].map((element) => {
        const { left, right, top, bottom } = element.getBoundingClientRect();
        return { left, right, top, bottom };
      }),
    }));
    expect(width).toBe(320);
    // 省略してよいのは、人の名前だけ。
    expect(clipped.filter((text) => !/^(あ|W)+$/.test(text ?? ""))).toEqual([]);
    for (const [index, a] of boxes.entries()) {
      expect(a.left).toBeGreaterThanOrEqual(16);
      expect(a.right).toBeLessThanOrEqual(304);
      for (const b of boxes.slice(index + 1)) {
        const apart =
          a.right <= b.left ||
          b.right <= a.left ||
          a.bottom <= b.top ||
          b.bottom <= a.top;
        expect(apart, `${JSON.stringify(a)} ${JSON.stringify(b)}`).toBe(true);
      }
    }
  }
  // iOSが入力のときに拡大しない大きさにする。
  for (const name of ["金額", "日付", "メモ", `${"W".repeat(20)}の負担`]) {
    const size = await field(page, name).evaluate((element) =>
      Number.parseFloat(getComputedStyle(element).fontSize),
    );
    expect(size).toBeGreaterThanOrEqual(16);
  }
});

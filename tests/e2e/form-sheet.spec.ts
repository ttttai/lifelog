import { expect, type Page, test } from "@playwright/test";
import { createEvents } from "./create-events";
import { openCalendar } from "./open-calendar";

test.use({ timezoneId: "Asia/Tokyo", hasTouch: true });

const NOW = "2027-01-14T03:00:00Z";
// 同じDBを使うほかのテストの月に出ないように、幅ごとに別の年を使う。
const inYear = (monthAndDay: string) =>
  `${test.info().project.name === "mobile" ? 2091 : 2092}-${monthAndDay}`;

type Point = { x: number; y: number };
type Tap = (at: Point) => Promise<void>;

const sheet = (page: Page) => page.getByRole("dialog");
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: true });
const settled = (page: Page) =>
  sheet(page).evaluate((element) =>
    Promise.all(element.getAnimations().map(({ finished }) => finished)),
  );
const taps = (page: Page): [string, Tap][] => [
  ["指", ({ x, y }) => page.touchscreen.tap(x, y)],
  // 押してから離すまでの間に閉じても、離したときのclickは届かない。
  ["マウス", ({ x, y }) => page.mouse.click(x, y, { delay: 80 })],
];

// 入力した値と、選んである値。
const inputs = (page: Page) =>
  page
    .locator("main")
    .locator("input, select, textarea")
    .evaluateAll((fields) =>
      (fields as HTMLInputElement[]).map(({ type, checked, value }) =>
        type === "radio" || type === "checkbox" ? checked : value,
      ),
    );

async function center(page: Page, name: string | RegExp): Promise<Point> {
  const box = await sheet(page)
    .getByRole("button", { name, exact: true })
    .boundingBox();
  if (!box) throw new Error("ボタンがありません");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

// 閉じたシートの下にあるものには何も届かず、開くボタンにフォーカスが戻る。
async function doubleTap(page: Page, tap: Tap, at: Point, opener: RegExp) {
  const before = await inputs(page);
  const url = page.url();
  await tap(at);
  await page.waitForTimeout(150);
  await tap(at);
  // 届いていれば、シートを開き直すか、画面を移る。
  await page.waitForTimeout(300);
  await expect(sheet(page)).toBeHidden();
  expect(page.url()).toBe(url);
  expect(await inputs(page)).toEqual(before);
  await expect(page.getByRole("button", { name: opener })).toBeFocused();
}

const categories = ["旅行", "仕事", "記念日", "食事"].map((name, index) => ({
  id: `category-${index}`,
  kind: "event",
  name,
  color: "sky",
  hidden: false,
}));

// 並び替えのテストと重ならないように、カテゴリは保存しない。
async function openEventForm(page: Page) {
  await page.route("**/categories**", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({
          status: 201,
          json: { ...categories[0], id: "new", name: "通院" },
        })
      : route.fulfill({ json: { categories } }),
  );
  await openCalendar(page, NOW);
  await page.goto("/events/new");
  await page.getByLabel("予定名").fill("健診");
}

async function openCategories(page: Page) {
  await page.getByRole("button", { name: /^カテゴリ: / }).click();
  await expect(sheet(page).getByText("食事")).toBeVisible();
  await settled(page);
}

test("カテゴリを選ぶ画面をダブルタップで閉じても、下のフォームは変わらない", async ({
  page,
}) => {
  await openEventForm(page);
  for (const [name, tap] of taps(page)) {
    for (const choice of ["なし", ...categories.map(({ name }) => name)]) {
      await test.step(`${name}で「${choice}」`, async () => {
        await openCategories(page);
        await doubleTap(page, tap, await center(page, choice), /^カテゴリ: /);
        await expect(button(page, `カテゴリ: ${choice}`)).toBeVisible();
      });
    }
    await test.step(`${name}で新しいカテゴリを保存`, async () => {
      await openCategories(page);
      await button(page, "＋ カテゴリを追加").click();
      await sheet(page).getByLabel("名前").fill("通院");
      await doubleTap(page, tap, await center(page, "保存"), /^カテゴリ: /);
      await expect(button(page, "カテゴリ: 通院")).toBeVisible();
    });
    await test.step(`${name}で外側`, async () => {
      const kind = await page.getByText("Todo", { exact: true }).last();
      const box = await kind.boundingBox();
      if (!box) throw new Error("切り替えがありません");
      await openCategories(page);
      await doubleTap(
        page,
        tap,
        { x: box.x + box.width / 2, y: box.y + box.height / 2 },
        /^カテゴリ: /,
      );
    });
  }
});

test("紐づく予定を選ぶ画面をダブルタップで閉じても、下のフォームは変わらない", async ({
  page,
}) => {
  await openCalendar(page, NOW);
  const titles = ["練習1", "練習2", "練習3", "練習4"];
  const removeEvents = await createEvents(
    page,
    titles.map((title) => ({ title, startDate: inYear("06-10") })),
  );
  await page.goto("/todos/new");
  await page.getByLabel("タイトル").fill("本を返す");
  await page.getByLabel("締切日").fill(inYear("06-10"));
  for (const [name, tap] of taps(page)) {
    for (const choice of ["なし", ...titles]) {
      await test.step(`${name}で「${choice}」`, async () => {
        await page.getByRole("button", { name: /^紐づく予定: / }).click();
        await expect(sheet(page).getByText("練習4").last()).toBeVisible();
        await settled(page);
        const row = choice === "なし" ? choice : new RegExp(`^${choice}`);
        await doubleTap(page, tap, await center(page, row), /^紐づく予定: /);
        await expect(button(page, `紐づく予定: ${choice}`)).toBeVisible();
      });
    }
  }
  await removeEvents();
});

test("選んだ少し後なら、同じ場所のメンバーを選べる", async ({ page }) => {
  test.skip(
    test.info().project.name !== "mobile",
    "選ぶ画面がメンバーの上に重なる幅だけで確かめる",
  );
  await openEventForm(page);
  await openCategories(page);
  // 選んである「全員」ではなく、左端のメンバーの上。
  const at = { ...(await center(page, "旅行")), x: 60 };
  await page.touchscreen.tap(at.x, at.y);
  await expect(sheet(page)).toBeHidden();
  const under = await page.evaluate(
    ({ x, y }) => document.elementFromPoint(x, y)?.getAttribute("type"),
    at,
  );
  expect(under).toBe("radio");
  const before = await inputs(page);
  await page.waitForTimeout(500);
  await page.touchscreen.tap(at.x, at.y);
  expect(await inputs(page)).not.toEqual(before);
});

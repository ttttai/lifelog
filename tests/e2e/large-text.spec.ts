import { expect, type Page, test } from "@playwright/test";
import { openCalendar } from "./open-calendar";

test.use({ timezoneId: "Asia/Tokyo" });

const NOW = "2027-01-14T03:00:00Z";
const SIZES = [
  { width: 320, height: 568 },
  { width: 375, height: 812 },
];

/** 値の全部を見せるには幅が足りない欄の名前。ブラウザは、日付の値を黙って切る。 */
const clipped = (page: Page) =>
  page
    .locator("input[type=date], input[type=time], form select")
    .evaluateAll((fields) =>
      (fields as HTMLInputElement[])
        .filter((field) => {
          const { width } = field.getBoundingClientRect();
          const { cssText } = field.style;
          field.style.cssText =
            "flex: none; width: max-content; max-width: none";
          const needed = field.getBoundingClientRect().width;
          field.style.cssText = cssText;
          // 日付の欄がないブラウザでは、ふつうの文字の欄になり、scrollWidthだけでわかる。
          const isPlainText = field.type === "text";
          return (
            (!isPlainText && width < needed - 0.5) ||
            field.scrollWidth > field.clientWidth
          );
        })
        .map(({ name, ariaLabel }) => name || ariaLabel),
    );
/** 画面の外に出た幅。 */
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

const forms: {
  name: string;
  path: string;
  fill: (page: Page) => Promise<void>;
}[] = [
  {
    name: "予定",
    path: "/events/new?day=2027-12-28",
    fill: async (page) => {
      await page.getByLabel("終日").setChecked(false);
      await page.getByLabel("繰り返し", { exact: true }).selectOption("weekly");
      await page.getByLabel("繰り返しの終了日").fill("2028-12-28");
    },
  },
  {
    name: "Todo",
    path: "/todos/new",
    fill: (page) =>
      page.getByLabel("締切日", { exact: true }).fill("2027-12-28"),
  },
  {
    name: "支出",
    path: "/transactions/new?kind=expense",
    fill: (page) => page.getByLabel("日付", { exact: true }).fill("2027-12-28"),
  },
  {
    name: "収入",
    path: "/transactions/new?kind=income",
    fill: (page) => page.getByLabel("日付", { exact: true }).fill("2027-12-28"),
  },
  {
    name: "固定費",
    path: "/fixed-costs/new",
    fill: async (page) => {
      await page.getByLabel("年", { exact: true }).selectOption("2028");
      await page.getByLabel("月", { exact: true }).selectOption("12");
    },
  },
];

for (const locale of ["ja-JP", "en-US"]) {
  test.describe(locale, () => {
    test.use({ locale });
    for (const { name, path, fill } of forms) {
      test(`文字を200%にしても、${name}の日付と時刻が切れず、横にはみ出さない`, async ({
        page,
      }) => {
        await openCalendar(page, NOW);
        for (const size of SIZES) {
          await page.setViewportSize(size);
          await page.goto(path);
          await fill(page);
          expect(await clipped(page)).toEqual([]);
          await page.addStyleTag({ content: "html { font-size: 200% }" });
          expect(await clipped(page)).toEqual([]);
          expect(await overflow(page)).toBe(0);
        }
      });
    }
  });
}

test("文字を200%にしても、切り替えのつまみが枠に収まる", async ({ page }) => {
  await openCalendar(page, NOW);
  await page.goto("/events/new?day=2027-12-28");
  const allDay = page.getByRole("switch", { name: "終日" });
  // 枠の内側に残る幅。上、右、下、左。
  const gaps = () =>
    allDay.evaluate(async (element) => {
      const knob = element.firstElementChild;
      if (!knob) throw new Error("つまみがありません");
      await Promise.all(
        knob.getAnimations().map((animation) => animation.finished),
      );
      const outer = element.getBoundingClientRect();
      const inner = knob.getBoundingClientRect();
      return [
        inner.top - outer.top,
        outer.right - inner.right,
        outer.bottom - inner.bottom,
        inner.left - outer.left,
      ];
    });
  for (const [size, gap] of [
    ["100%", 3],
    ["200%", 6],
  ] as const) {
    await page.addStyleTag({ content: `html { font-size: ${size} }` });
    await allDay.setChecked(false);
    const [top, right, bottom, left] = await gaps();
    expect([top, bottom, left]).toEqual([gap, gap, gap]);
    expect(right).toBeGreaterThan(gap);
    await allDay.setChecked(true);
    expect((await gaps()).slice(0, 3)).toEqual([gap, gap, gap]);
  }
});

test("文字を200%にしても、つながらないことの知らせが読めて、横にはみ出さない", async ({
  page,
}) => {
  await openCalendar(page, NOW);
  await page.goto("/settings");
  await expect(page.getByRole("button", { name: "ログアウト" })).toBeVisible();
  // 切れる前に始まった読み込みが残っていると、戻っても読み直さない。
  await page.waitForLoadState("networkidle");
  await page.route("**/api/me", (route) => route.abort());
  await page.evaluate(() =>
    window.dispatchEvent(new Event("visibilitychange")),
  );
  const message = page.getByRole("alert");
  const retry = page.getByRole("button", { name: "もう一度試す" });
  await expect(retry).toBeVisible({ timeout: 15_000 });
  const lines = () =>
    message.evaluate(
      (element) =>
        element.getBoundingClientRect().height /
        Number.parseFloat(getComputedStyle(element).lineHeight),
    );
  const boxes = async () => {
    const [text, pressed] = await Promise.all([
      message.boundingBox(),
      retry.boundingBox(),
    ]);
    if (!text || !pressed) throw new Error("表示されていません");
    return { text, pressed };
  };
  for (const size of SIZES) {
    await page.setViewportSize(size);
    await page.addStyleTag({ content: "html { font-size: 100% }" });
    // いつもの大きさでは、文の右にボタンが並ぶ。
    const usual = await boxes();
    expect(usual.pressed.x).toBeGreaterThanOrEqual(
      usual.text.x + usual.text.width,
    );
    await page.addStyleTag({ content: "html { font-size: 200% }" });
    expect(await lines()).toBeLessThan(2.5);
    const { pressed } = await boxes();
    expect(pressed.x).toBeGreaterThanOrEqual(0);
    expect(pressed.x + pressed.width).toBeLessThanOrEqual(size.width);
    expect(await overflow(page)).toBe(0);
  }
});

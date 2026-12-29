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
    fill: (page) => page.getByLabel("締切日（").fill("2027-12-28"),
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

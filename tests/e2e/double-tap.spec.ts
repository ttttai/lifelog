import { expect, type Page, test } from "@playwright/test";
import { createEvents } from "./create-events";
import { openCalendar } from "./open-calendar";

test.use({ timezoneId: "Asia/Tokyo", hasTouch: true });

const NOW = "2027-01-14T03:00:00Z";
// 同じDBを使うほかのテストの月に出ないように、幅ごとに別の年を使う。
const years: Record<string, number> = {
  mobile: 2087,
  desktop: 2088,
  webkit: 2089,
};
const inYear = (monthAndDay: string) => {
  const year = years[test.info().project.name];
  if (!year) throw new Error("このプロジェクトで使う年がありません");
  return `${year}-${monthAndDay}`;
};

let cleanUp: (() => Promise<void>) | undefined;
test.afterEach(async () => {
  await cleanUp?.();
  cleanUp = undefined;
});

type Point = { x: number; y: number };
type Tap = (at: Point) => Promise<void>;

const sheet = (page: Page) => page.getByRole("dialog");
const taps = (page: Page): [string, Tap][] => [
  ["指", ({ x, y }) => page.touchscreen.tap(x, y)],
  ["マウス", ({ x, y }) => page.mouse.click(x, y, { delay: 40 })],
];
const settled = (page: Page) =>
  sheet(page).evaluate((element) =>
    Promise.all(element.getAnimations().map(({ finished }) => finished)),
  );

async function doubleTap(page: Page, tap: Tap, at: Point) {
  await tap(at);
  await page.waitForTimeout(120);
  await tap(at);
}

// 並び替えのテストと重ならないように、カテゴリは保存しない。読み込みが遅いときも確かめる。
async function openEventForm(page: Page, { delay = 0, count = 12 } = {}) {
  const categories = Array.from({ length: count }, (_, index) => ({
    id: `category-${index}`,
    kind: "event",
    name: `分類${index}`,
    color: "sky",
    hidden: false,
  }));
  await page.route("**/categories**", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, delay));
    await route.fulfill({ json: { categories } });
  });
  await openCalendar(page, NOW);
  await page.goto("/events/new");
  await page.getByLabel("予定名").fill("健診");
}

const opener = (page: Page, name: string) =>
  page.getByRole("button", { name: new RegExp(`^${name}: `) });

/** 開くボタンを、選ぶ画面の行が重なる高さまで動かして、押す場所を返す。 */
async function placeOf(page: Page, name: string): Promise<Point> {
  const target = opener(page, name);
  await target.evaluate((element) => {
    const root = document.documentElement;
    const { top } = element.getBoundingClientRect();
    root.style.paddingTop = `${500 - top + (Number.parseFloat(root.style.paddingTop) || 0)}px`;
  });
  const box = await target.boundingBox();
  if (!box) throw new Error("ボタンがありません");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** 押す場所に、行があるか。 */
const rowAt = (page: Page, { x, y }: Point) =>
  page.evaluate(
    ([x, y]) =>
      document.elementFromPoint(x, y)?.closest("[role=dialog] li button")
        ?.textContent ?? null,
    [x, y] as const,
  );

for (const delay of [0, 60]) {
  test(`「カテゴリ」をダブルタップしても、開くだけで何も選ばない（読み込みは${delay}ミリ秒）`, async ({
    page,
  }) => {
    await openEventForm(page, { delay });
    for (const [name, tap] of taps(page)) {
      await test.step(name, async () => {
        const at = await placeOf(page, "カテゴリ");
        await doubleTap(page, tap, at);
        // 届いていれば、選んで閉じる。
        await page.waitForTimeout(500);
        await expect(sheet(page)).toBeVisible();
        const row = await rowAt(page, at);
        expect(row).not.toBeNull();

        // 少し待てば、同じ場所の行を選べる。
        await tap(at);
        await expect(sheet(page)).toBeHidden();
        await expect(opener(page, "カテゴリ")).toHaveAccessibleName(
          `カテゴリ: ${row}`,
        );
        await page.waitForTimeout(500);
      });
    }
  });
}

test("端末が遅く、2回目の後で開いても、開くだけになる", async ({ page }) => {
  await openEventForm(page);
  for (const [name, tap] of taps(page)) {
    await test.step(name, async () => {
      const at = await placeOf(page, "カテゴリ");
      await page.evaluate(() =>
        window.addEventListener(
          "click",
          () => {
            const start = performance.now();
            while (performance.now() - start < 700);
          },
          { capture: true, once: true },
        ),
      );
      const first = tap(at);
      await page.waitForTimeout(120);
      await tap(at);
      await first;
      await page.waitForTimeout(500);
      expect(await rowAt(page, at)).not.toBeNull();
      await page.keyboard.press("Escape");
      await expect(sheet(page)).toBeHidden();
    });
  }
});

test("「＋ カテゴリを追加」をダブルタップしても、追加の欄を開くだけになる", async ({
  page,
}) => {
  // カテゴリが少ないと、ボタンと同じ高さに色が並ぶ。
  await openEventForm(page, { count: 1 });
  await opener(page, "カテゴリ").click();
  await settled(page);
  const add = sheet(page).getByRole("button", { name: "＋ カテゴリを追加" });
  const box = await add.boundingBox();
  if (!box) throw new Error("ボタンがありません");
  const colors = () =>
    sheet(page)
      .getByRole("radio")
      .evaluateAll((radios) =>
        radios.map((radio) => (radio as HTMLInputElement).checked),
      );
  await add.press("Enter");
  await expect(sheet(page)).toHaveAccessibleName("カテゴリを追加");
  const first = await colors();
  expect(first).toContain(true);
  // ボタンの上に出る、まだ選んでいない色。
  const xs = await sheet(page)
    .getByRole("radio")
    .evaluateAll(
      (radios, { x, y, width, height }) =>
        (radios as HTMLInputElement[])
          .filter(({ checked }) => !checked)
          .map((radio) => radio.getBoundingClientRect())
          .filter(
            ({ top, bottom, left, right }) =>
              top < y + height / 2 &&
              bottom > y + height / 2 &&
              left > x &&
              right < x + width,
          )
          .map(({ left, right }) => (left + right) / 2),
      box,
    );
  expect(xs).not.toEqual([]);
  for (const [name, tap] of taps(page)) {
    for (const x of xs) {
      await test.step(`${name}で左から${Math.round(x)}px`, async () => {
        await sheet(page).getByRole("button", { name: "戻る" }).press("Enter");
        await expect(add).toBeVisible();
        const at = { x, y: box.y + box.height / 2 };
        await doubleTap(page, tap, at);
        await page.waitForTimeout(500);
        await expect(sheet(page)).toHaveAccessibleName("カテゴリを追加");
        expect(await colors()).toEqual(first);

        // 少し待てば、同じ場所の色を選べる。
        await tap(at);
        expect(await colors()).not.toEqual(first);
      });
    }
  }
});

test("「紐づく予定」をダブルタップしても、開くだけで何も選ばない", async ({
  page,
}) => {
  await openCalendar(page, NOW);
  cleanUp = await createEvents(
    page,
    Array.from({ length: 8 }, (_, index) => ({
      title: `練習${index}`,
      startDate: inYear("06-10"),
    })),
  );
  await page.goto("/todos/new");
  await page.getByLabel("タイトル").fill("本を返す");
  await page.getByLabel("締切日", { exact: true }).fill(inYear("06-10"));
  for (const [name, tap] of taps(page)) {
    await test.step(name, async () => {
      const at = await placeOf(page, "紐づく予定");
      await doubleTap(page, tap, at);
      await page.waitForTimeout(500);
      await expect(sheet(page)).toBeVisible();
      expect(await rowAt(page, at)).not.toBeNull();

      await tap(at);
      await expect(sheet(page)).toBeHidden();
      await expect(opener(page, "紐づく予定")).not.toHaveAccessibleName(
        "紐づく予定: なし",
      );
      await page.waitForTimeout(500);
    });
  }
});

test("日付をダブルタップしても、1日の詳細を開くだけになる", async ({
  page,
}) => {
  const month = inYear("07");
  await openCalendar(page, NOW, `/?month=${month}`);
  // 予定が多い日は、シートが高くなり、日付の上に行が重なる。
  const busy = [`${month}-21`, `${month}-28`];
  cleanUp = await createEvents(
    page,
    busy.flatMap((startDate) =>
      Array.from({ length: 10 }, (_, index) => ({
        title: `用事${index}`,
        startDate,
      })),
    ),
  );
  await page.reload();
  await expect(page.getByTestId("month-summary")).toContainText("予定20件");
  let rows = 0;
  let backdrops = 0;
  for (const [name, tap] of taps(page)) {
    for (const date of [`${month}-02`, `${month}-08`, ...busy]) {
      await test.step(`${name}で${date}`, async () => {
        const box = await page.locator(`#day-${date}`).boundingBox();
        if (!box) throw new Error("マスがありません");
        const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        await doubleTap(page, tap, at);
        await page.waitForTimeout(500);
        await expect(sheet(page)).toBeVisible();
        await expect(page).toHaveURL(`/?month=${month}&day=${date}`);

        const under = await page.evaluate(({ x, y }) => {
          const element = document.elementFromPoint(x, y);
          if (element?.closest("[role=dialog] a")) return "row";
          return element?.closest("[role=dialog]") ? "sheet" : "backdrop";
        }, at);
        if (under === "row") rows++;
        if (under === "backdrop") {
          backdrops++;
          // 少し待てば、同じ場所の外側を押して閉じられる。
          await tap(at);
        } else {
          await page.keyboard.press("Escape");
        }
        await expect(sheet(page)).toBeHidden();
        await page.waitForTimeout(500);
      });
    }
  }
  // 行の上も、外側も、確かめられている。
  expect(rows).toBeGreaterThan(0);
  expect(backdrops).toBeGreaterThan(0);
});

test("開いてすぐでも、離れた場所とキーボードの操作は受け付ける", async ({
  page,
}) => {
  await openEventForm(page);
  for (const [name, tap] of taps(page)) {
    await test.step(name, async () => {
      const at = await placeOf(page, "カテゴリ");
      await tap(at);
      await expect(sheet(page)).toBeVisible();
      // シートの外側。
      await tap({ x: 5, y: 5 });
      await expect(sheet(page)).toBeHidden();
      await page.waitForTimeout(500);
    });
  }
  const at = await placeOf(page, "カテゴリ");
  await page.mouse.click(at.x, at.y);
  await sheet(page)
    .getByRole("button", { name: "分類1", exact: true })
    .press("Enter");
  await expect(opener(page, "カテゴリ")).toHaveAccessibleName(
    "カテゴリ: 分類1",
  );
});

test("「進む」と、直接開いたURLでは、すぐに押せる", async ({ page }) => {
  await openCalendar(page, NOW, `/?day=2027-01-20`);
  await expect(sheet(page)).toBeVisible();
  await page.touchscreen.tap(5, 5);
  await expect(sheet(page)).toBeHidden();

  await page.locator("#day-2027-01-20").press("Enter");
  await expect(sheet(page)).toBeVisible();
  await page.goBack();
  await expect(sheet(page)).toBeHidden();
  await page.goForward();
  await expect(sheet(page)).toBeVisible();
  await page.touchscreen.tap(5, 5);
  await expect(sheet(page)).toBeHidden();
});

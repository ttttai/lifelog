import { expect, type Page, test } from "@playwright/test";
import { createEvents } from "./create-events";
import { homeHeading } from "./home";
import { headingLayout, layout } from "./layout";
import { openCalendar } from "./open-calendar";
import { fingerDrag } from "./touch";

test.use({ hasTouch: true });

const NOW = "2027-01-14T03:00:00Z";
// 同じDBを使うほかのテストの月に出ないように、幅ごとに別の年を使う。
const years: Record<string, number> = {
  mobile: 2051,
  desktop: 2052,
  webkit: 2053,
};
const inYear = (monthAndDay: string) => {
  const year = years[test.info().project.name];
  if (!year) throw new Error("このプロジェクトで使う年がありません");
  return `${year}-${monthAndDay}`;
};

const sheet = (page: Page) => page.getByRole("dialog");
const day = (page: Page, date: string) =>
  page
    .getByRole("button", { includeHidden: true })
    .filter({ has: page.locator(`time[datetime="${date}"]`) });
const entries = (page: Page) => sheet(page).getByRole("listitem");
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 768;
const wholeLayout = async (page: Page) => ({
  ...(await layout(page)),
  ...(await headingLayout(page)),
  scroll: await page.evaluate(() => [window.scrollX, window.scrollY]),
});
const settled = (page: Page) =>
  sheet(page).evaluate((element) =>
    Promise.all(element.getAnimations().map(({ finished }) => finished)),
  );
const sheetBox = async (page: Page) => {
  await settled(page);
  const box = await sheet(page).boundingBox();
  if (!box) throw new Error("シートがありません");
  return box;
};

test("複数日の予定の途中の日を開き、読み込み直しても開いたままになる", async ({
  page,
}) => {
  await openCalendar(page, NOW, `/?month=${inYear("03")}`);
  const removeEvents = await createEvents(page, [
    { title: "温泉旅行", startDate: inYear("03-10"), endDate: inYear("03-12") },
    {
      title: "歯医者",
      startDate: inYear("03-11"),
      startTime: "10:00",
      endTime: "11:00",
      mine: true,
    },
  ]);
  await page.reload();
  await expect(page.getByTestId("month-summary")).toContainText("予定2件");

  await day(page, inYear("03-11")).click();

  const expected = [/温泉旅行10日〜12日・全員/, /歯医者10:00〜11:00・/];
  await expect(sheet(page)).toHaveAccessibleName(/^3月11日\(.\)$/);
  await expect(entries(page)).toHaveText(expected);
  const url = `/?month=${inYear("03")}&day=${inYear("03-11")}`;
  await expect(page).toHaveURL(url);

  await page.reload();
  await expect(entries(page)).toHaveText(expected);
  await expect(page).toHaveURL(url);
  // カレンダーから開いた履歴は残っているので、読み込み直した後も戻って閉じる。
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(`/?month=${inYear("03")}`);
  await expect(day(page, inYear("03-11"))).toBeFocused();
  await removeEvents();
});

test("どの方法で閉じても、カレンダーは動かず、押した日付に戻る", async ({
  page,
  browserName,
}) => {
  const month = inYear("04");
  const date = `${month}-15`;
  await openCalendar(page, NOW, `/?month=${month}`);
  await expect(page.getByTestId("month-summary")).toContainText("予定0件");
  const first = await wholeLayout(page);
  expect(first.cells).toHaveLength(42);
  const historyLength = await page.evaluate(() => window.history.length);

  const ways: [string, () => Promise<unknown>][] = [
    ["外側", () => page.mouse.click(5, 5)],
    ["外側のタップ", () => page.touchscreen.tap(5, 5)],
    ["Escape", () => page.keyboard.press("Escape")],
    ["戻る", () => page.goBack()],
  ];
  if (!isPhone(page)) {
    ways.push([
      "×",
      () => page.getByRole("button", { name: "閉じる" }).click(),
    ]);
  } else if (browserName === "chromium") {
    const drag = fingerDrag(await page.context().newCDPSession(page));
    ways.push([
      "下へのスワイプ",
      async () => {
        const { y } = await sheetBox(page);
        await drag([{ x: 187, y: y + 40 }], { x: 0, y: 150 });
      },
    ]);
  }

  for (const [name, close] of ways) {
    await test.step(name, async () => {
      await day(page, date).click();
      await expect(sheet(page)).toBeVisible();
      expect(await wholeLayout(page)).toEqual(first);
      await page.mouse.wheel(0, 300);
      await close();
      await expect(sheet(page)).toBeHidden();
      await expect(day(page, date)).toBeFocused();
      await expect(page).toHaveURL(`/?month=${month}`);
      expect(await wholeLayout(page)).toEqual(first);
    });
  }
  expect(await page.evaluate(() => window.history.length)).toBe(
    historyLength + 1,
  );
});

test("dayの付いたURLを開いたときは、閉じても前のページに戻らない", async ({
  page,
}) => {
  await openCalendar(page, NOW);
  const date = inYear("05-15");
  await page.goto(`/?day=${date}`);
  await expect(sheet(page)).toBeVisible();

  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");

  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(`/?month=${inYear("05")}`);
  await expect(day(page, date)).toBeFocused();
});

test("予定が多い日は、シートの中だけがスクロールする", async ({
  page,
  browserName,
}) => {
  const date = inYear("06-15");
  await openCalendar(page, NOW, `/?month=${inYear("06")}`);
  const removeEvents = await createEvents(
    page,
    Array.from({ length: 20 }, (_, i) => ({
      title: `${String(i).padStart(2, "0")}${"長".repeat(98)}`,
      startDate: date,
    })),
  );
  await page.reload();
  await expect(page.getByTestId("month-summary")).toContainText("予定20件");
  const first = await wholeLayout(page);
  await day(page, date).click();
  await expect(entries(page)).toHaveCount(20);

  const box = await sheetBox(page);
  const height = page.viewportSize()?.height ?? 0;
  if (isPhone(page)) {
    expect(box.height).toBeCloseTo(height * 0.9, 0);
    expect(box.y + box.height).toBeCloseTo(height, 0);
  } else {
    expect(box).toMatchObject({ width: 390, height: 540 });
  }
  // 名前は折り返して、横にはみ出さない。
  const list = sheet(page).getByRole("list");
  expect(
    await list.evaluate((element) => element.scrollWidth - element.clientWidth),
  ).toBe(0);

  const title = sheet(page).getByRole("heading", { level: 2 });
  const titleBox = await title.boundingBox();
  const last = entries(page).last();
  await expect(last).not.toBeInViewport();
  if (browserName === "chromium" && isPhone(page)) {
    // 一覧を上へも下へもスワイプしても、閉じない。
    const drag = fingerDrag(await page.context().newCDPSession(page));
    const middle = { x: 187, y: box.y + 400 };
    await drag([middle], { x: 0, y: -200 });
    await expect
      .poll(() => entries(page).first().boundingBox())
      .not.toMatchObject({ y: box.y + 92 });
    await drag([middle], { x: 0, y: 150 });
    await expect(sheet(page)).toBeVisible();
  }
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  expect(await title.boundingBox()).toEqual(titleBox);
  expect(await sheetBox(page)).toEqual(box);
  expect(await wholeLayout(page)).toEqual(first);
  await removeEvents();
});

test("少しだけ引いて離すと元に戻り、中央に出す幅では引いても閉じない", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium");
  await openCalendar(page, NOW);
  await day(page, "2027-01-20").click();
  const box = await sheetBox(page);
  const drag = fingerDrag(await page.context().newCDPSession(page));
  const title = { x: box.x + 60, y: box.y + 40 };

  await drag([title], { x: 0, y: isPhone(page) ? 40 : 200 });

  await expect.poll(() => sheet(page).boundingBox()).toEqual(box);
});

test("切り欠きのある横向きの画面でも、開いて動かない", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium" || !isPhone(page));
  await openCalendar(page, NOW);
  await page.setViewportSize({ width: 700, height: 375 });
  const before = await wholeLayout(page);
  const devtools = await page.context().newCDPSession(page);
  await devtools.send("Emulation.setSafeAreaInsetsOverride", {
    insets: { left: 44, right: 44, bottom: 21 },
  });
  await expect.poll(() => wholeLayout(page)).not.toEqual(before);
  const first = await wholeLayout(page);
  expect(first.table[0]?.left).toBe(44);

  await day(page, "2027-01-20").click();

  await expect(sheet(page)).toBeVisible();
  expect(await wholeLayout(page)).toEqual(first);
  const heading = await sheet(page)
    .getByRole("heading", { level: 2 })
    .boundingBox();
  expect(heading?.x).toBe(64);
});

test("動きを減らす設定では、すぐに出す", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openCalendar(page, NOW);

  await day(page, "2027-01-20").click();

  await expect(sheet(page)).toHaveCSS("animation-name", "none");
});

test("同じマスの中のスワイプでも、月が変わり、日付は開かない", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium" || isPhone(page));
  await openCalendar(page, NOW);
  const box = await day(page, "2027-01-20").boundingBox();
  if (!box) throw new Error("マスがありません");
  const drag = fingerDrag(await page.context().newCDPSession(page));
  const start = { x: box.x + box.width - 20, y: box.y + 50 };
  expect(box.width).toBeGreaterThan(100);

  await drag([start], { x: -80, y: 0 });
  await expect(homeHeading(page)).toHaveText("2027年2月");
  // 2本の指を同じマスに置いて、ほとんど動かさずに離す。
  await drag([start, { x: start.x - 60, y: start.y }], { x: 2, y: 0 });

  // 開いていたら、見出しは読み上げの対象から外れる。
  await drag([start], { x: -80, y: 0 });
  await expect(homeHeading(page)).toHaveText("2027年3月");
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL("/?month=2027-03");
});

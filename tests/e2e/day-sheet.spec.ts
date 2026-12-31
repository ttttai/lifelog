import { expect, type Page, test } from "@playwright/test";
import { createEvents } from "./create-events";
import { homeHeading } from "./home";
import { headingLayout, layout } from "./layout";
import { openCalendar } from "./open-calendar";
import { scrolledToEnd } from "./scrolled-to-end";
import { skipRetryWaits } from "./skip-retry-waits";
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
    // 中身が収まっていれば、どこからでも引ける。
    ways.push([
      "中身の下へのスワイプ",
      async () => {
        const { y, height } = await sheetBox(page);
        await drag([{ x: 187, y: y + height / 2 }], { x: 0, y: 150 });
      },
    ]);
  }

  for (const [name, close] of ways) {
    await test.step(name, async () => {
      await day(page, date).click();
      await expect(sheet(page)).toBeVisible();
      expect(await wholeLayout(page)).toEqual(first);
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
  // ホイールは順番に届くので、2回目で一覧が動けば、外側での1回目も終わっている。
  const firstTop = async () => (await entries(page).first().boundingBox())?.y;
  const before = (await firstTop()) ?? 0;
  await page.mouse.move(5, 5);
  await page.mouse.wheel(0, 300);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 100_000);
  await expect.poll(firstTop).toBeLessThan(before - 300);
  await scrolledToEnd(last);
  await expect(last).toBeInViewport({ ratio: 1 });
  // 端まで動かした後のホイールも、後ろへ伝わらない。
  await page.mouse.wheel(0, 300);
  // マウスのドラッグでも、一覧からは引けない。
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height - 20);
  await page.mouse.up();
  await expect(sheet(page)).toBeVisible();
  expect(await sheetBox(page)).toEqual(box);
  if (browserName === "chromium" && isPhone(page)) {
    // 一覧を下へも上へもスワイプしても、閉じない。
    const drag = fingerDrag(await page.context().newCDPSession(page));
    const middle = { x: 187, y: box.y + 400 };
    const bottom = (await firstTop()) ?? 0;
    await drag([middle], { x: 0, y: 150 });
    await expect.poll(firstTop).toBeGreaterThan(bottom + 50);
    await drag([middle], { x: 0, y: -200 });
    await expect(sheet(page)).toBeVisible();
  }
  expect(await title.boundingBox()).toEqual(titleBox);
  expect(await sheetBox(page)).toEqual(box);
  expect(await wholeLayout(page)).toEqual(first);
  await removeEvents();
});

test("キーボードだけで、多い予定の最後まで見て閉じられる", async ({ page }) => {
  const date = inYear("07-15");
  await openCalendar(page, NOW, `/?month=${inYear("07")}`);
  const removeEvents = await createEvents(
    page,
    Array.from({ length: 20 }, (_, i) => ({
      title: `用事${i}`,
      startDate: date,
    })),
  );
  await page.reload();
  await expect(page.getByTestId("month-summary")).toContainText("予定20件");

  await day(page, date).press("Enter");
  await expect(sheet(page)).toBeFocused();
  await expect(entries(page)).toHaveCount(20);
  await expect(entries(page).last()).not.toBeInViewport();
  const content = sheet(page).getByRole("region", {
    name: /^7月15日.*の内容$/,
  });
  await expect(async () => {
    await page.keyboard.press("Tab");
    await expect(content).toBeFocused({ timeout: 200 });
  }).toPass();
  await expect(content).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("End");
  await expect(entries(page).last()).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Escape");

  await expect(sheet(page)).toBeHidden();
  await expect(day(page, date)).toBeFocused();
  await removeEvents();
});

test("家計簿で読み込みに失敗しても、カレンダーを動かさずに試し直せる", async ({
  page,
}) => {
  const month = inYear("09");
  await openCalendar(page, NOW, `/?month=${month}&view=account-book`);
  const first = await wholeLayout(page);
  let offline = true;
  await page.route("**/api/groups/*/events?*", (route) =>
    offline ? route.abort() : route.continue(),
  );
  await page.goto(`/?month=${month}&view=account-book&day=${month}-15`);

  const retry = sheet(page).getByRole("button", { name: "もう一度試す" });
  // 開く前に時計を進めると、ログインの確認が時間切れになる。
  await expect(sheet(page)).toBeVisible();
  await skipRetryWaits(page, retry);
  expect(await wholeLayout(page)).toEqual(first);
  offline = false;
  await retry.click();

  await expect(
    sheet(page).getByText("予定もTodoも家計簿の記録もありません"),
  ).toBeVisible();
  await expect(retry).toBeHidden();
  expect(await wholeLayout(page)).toEqual(first);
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

test("詳細を下までスクロールして予定を開き、戻ると、同じ位置に戻る", async ({
  page,
}) => {
  const date = inYear("11-12");
  await openCalendar(page, NOW, `/?month=${inYear("11")}`);
  const removeEvents = await createEvents(
    page,
    Array.from({ length: 16 }, (_, index) => ({
      title: `用事${index}`,
      startDate: date,
    })),
  );
  await page.setViewportSize({ width: 375, height: 568 });
  await page.reload();
  await day(page, date).click();
  await expect(entries(page)).toHaveCount(16);
  await settled(page);
  // 家計簿を読み込み終えると、一覧の下の表示が消えて中身が短くなる。
  await expect(sheet(page).getByText("読み込み中…")).toBeHidden();
  // 中身がスクロールする部分の位置。
  const scrolled = () =>
    sheet(page).evaluate((element) =>
      Math.max(
        ...[...element.querySelectorAll("*")].map((each) => each.scrollTop),
      ),
    );
  await entries(page).last().scrollIntoViewIfNeeded();
  const before = await scrolled();
  expect(before).toBeGreaterThan(200);

  await entries(page).last().getByRole("link").click();
  await expect(sheet(page)).toBeHidden();
  await page.goBack();
  await expect(entries(page)).toHaveCount(16);
  await expect(async () => expect(await scrolled()).toBe(before)).toPass();

  await removeEvents();
});

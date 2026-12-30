import { expect, type Page, test } from "@playwright/test";
import { createEvents } from "./create-events";
import { homeHeading } from "./home";
import { openCalendar } from "./open-calendar";

test.use({ timezoneId: "Asia/Tokyo" });

// 日本時間の12時。
const NOW = "2027-01-14T03:00:00Z";
// 同じDBを使うほかのテストの月に出ないように、幅ごとに別の年を使う。
const years: Record<string, number> = { mobile: 2061, desktop: 2062 };
const inYear = (monthAndDay: string) => {
  const year = years[test.info().project.name];
  if (!year) throw new Error("このプロジェクトで使う年がありません");
  return `${year}-${monthAndDay}`;
};

const sheet = (page: Page) => page.getByRole("dialog");
const day = (page: Page, date: string) =>
  page
    .getByRole("button")
    .filter({ has: page.locator(`time[datetime="${date}"]`) });
const summary = (page: Page) => page.getByTestId("month-summary");
const field = (page: Page, name: string) =>
  page.getByLabel(name, { exact: true });
const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();
const heading = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true });

test("時刻のある予定を、その日の詳細から追加し、編集し、削除する", async ({
  page,
}) => {
  const [month, date] = [inYear("03"), inYear("03-11")];
  await openCalendar(page, NOW, `/?month=${month}`);
  await expect(summary(page)).toContainText("予定0件");
  await day(page, date).click();
  await sheet(page).getByRole("link", { name: "この日に追加" }).click();

  await expect(heading(page, "追加")).toBeFocused();
  await expect(field(page, "開始日")).toHaveValue(date);
  await expect(field(page, "開始時刻")).toHaveValue("13:00");
  await expect(field(page, "終了時刻")).toHaveValue("14:00");
  await field(page, "予定名").fill("友人とランチ");
  await field(page, "開始時刻").fill("18:30");
  await expect(field(page, "終了時刻")).toHaveValue("19:30");
  await field(page, "場所").fill("駅前");
  await field(page, "メモ").fill("予約済み\n2名");
  // 続けて押しても、1件だけ作る。
  await page.getByRole("button", { name: "保存" }).dblclick();

  await expect(sheet(page).getByRole("listitem")).toHaveText([
    /友人とランチ18:30〜19:30・全員/,
  ]);
  await expect(page).toHaveURL(`/?month=${month}&day=${date}`);

  await sheet(page).getByRole("link", { name: "友人とランチ" }).click();
  await expect(heading(page, "予定")).toBeFocused();
  await expect(page.getByText("予約済み\n2名")).toBeVisible();
  await page.getByRole("link", { name: "編集" }).click();
  await expect(field(page, "予定名")).toHaveValue("友人とランチ");
  await expect(heading(page, "予定を編集")).toBeFocused();
  await field(page, "予定名").fill("ディナー");
  await field(page, "予定名").press("Enter");
  await expect(
    page.getByRole("heading", { level: 2, name: "ディナー" }),
  ).toBeVisible();

  await press(page, "予定を削除");
  const confirm = page.getByRole("alertdialog", {
    name: "「ディナー」を削除しますか？",
  });
  await expect(
    confirm.getByRole("button", { name: "キャンセル" }),
  ).toBeFocused();
  await confirm.getByRole("button", { name: "削除する" }).click();

  await expect(
    sheet(page).getByText("予定もTodoも家計簿の記録もありません"),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(`/?month=${month}`);
  await expect(summary(page)).toContainText("予定0件");
});

test("月をまたぐ終日の予定が、保存した直後から両方の月に出る", async ({
  page,
}) => {
  await openCalendar(page, NOW, `/?month=${inYear("05")}`);
  await expect(summary(page)).toContainText("予定0件");
  await page.getByRole("link", { name: "追加", exact: true }).click();
  await field(page, "予定名").fill("長い旅行");
  await page.getByRole("switch", { name: "終日" }).click();
  await field(page, "開始日").fill(inYear("05-30"));
  await expect(field(page, "終了日")).toHaveValue(inYear("05-30"));
  await field(page, "終了日").fill(inYear("06-02"));
  await press(page, "保存");

  await expect(homeHeading(page)).toContainText("5月");
  await expect(summary(page)).toContainText("予定1件");
  await press(page, "次の月");
  await expect(homeHeading(page)).toContainText("6月");
  await expect(summary(page)).toContainText("予定1件");
  await day(page, inYear("06-02")).click();
  await sheet(page).getByRole("link", { name: "長い旅行" }).click();
  await press(page, "予定を削除");
  await press(page, "削除する");
  await expect(
    sheet(page).getByText("予定もTodoも家計簿の記録もありません"),
  ).toBeVisible();
});

test("毎月31日の予定は、31日のある月だけに出て、すべての回を消せる", async ({
  page,
}) => {
  await openCalendar(page, NOW, `/?day=${inYear("08-31")}`);
  await sheet(page).getByRole("link", { name: "この日に追加" }).click();
  await field(page, "予定名").fill("月末の支払い");
  await field(page, "繰り返し").selectOption("毎月");
  await field(page, "繰り返しの終了日").fill(inYear("12-31"));
  await press(page, "保存");
  await expect(sheet(page)).toBeVisible();

  for (const [month, count] of [
    ["08", 1],
    ["09", 0],
    ["10", 1],
    ["11", 0],
    ["12", 1],
  ] as const) {
    await page.goto(`/?month=${inYear(month)}`);
    await expect(summary(page)).toContainText(`予定${count}件`);
  }
  await day(page, inYear("12-31")).click();
  await sheet(page).getByRole("link", { name: "月末の支払い" }).click();
  await expect(page.getByText("毎月・")).toBeVisible();
  await press(page, "予定を削除");
  await expect(page.getByRole("alertdialog")).toContainText(
    "繰り返しの予定は、すべての回が消えます。",
  );
  await press(page, "削除する");
  await expect(
    sheet(page).getByText("予定もTodoも家計簿の記録もありません"),
  ).toBeVisible();
  await page.goto(`/?month=${inYear("08")}`);
  await expect(summary(page)).toContainText("予定0件");
});

test("終了日が前の予定と、片方の時刻だけの予定は、理由を出して保存しない", async ({
  page,
}) => {
  await openCalendar(page, NOW);
  await page.goto("/events/new");
  await field(page, "予定名").fill("a");
  await field(page, "終了日").fill("2027-01-13");
  await field(page, "終了時刻").fill("");
  await press(page, "保存");

  await expect(field(page, "終了日")).toBeFocused();
  await expect(
    page.getByText("終了日は開始日以降にしてください"),
  ).toBeVisible();
  await expect(
    page.getByText("終了時刻を正しく入力してください"),
  ).toBeVisible();
  await expect(page).toHaveURL("/events/new");
});

test("年を1桁ずつ打っても、終了日がおかしな日付にならない", async ({
  page,
}) => {
  await openCalendar(page, NOW);
  await page.goto("/events/new?day=2027-01-24");
  const start = field(page, "開始日");
  await field(page, "終了日").fill("2027-01-26");
  await start.click({ position: { x: 5, y: 10 } });
  // 月と日の並びは言語で変わるので、年の欄まで進めてから打つ。
  const before = await start.inputValue();
  await start.press("ArrowRight");
  await start.press("ArrowRight");
  await start.pressSequentially("2028");

  expect(before).toBe("2027-01-24");
  await expect(start).toHaveValue("2028-01-24");
  await expect(field(page, "終了日")).toHaveValue("2028-01-26");
});

test("ほかのブラウザで先に変更されていたら、上書きしない", async ({
  page,
  browser,
}) => {
  const date = inYear("07-15");
  await openCalendar(page, NOW, `/?day=${date}`);
  const removeEvents = await createEvents(page, [
    { title: "打合せ", startDate: date },
  ]);
  await page.reload();
  const context = await browser.newContext({ timezoneId: "Asia/Tokyo" });
  const other = await context.newPage();
  await openCalendar(other, NOW, `/?day=${date}`);
  for (const each of [page, other]) {
    await sheet(each).getByRole("link", { name: "打合せ" }).click();
    await each.getByRole("link", { name: "編集" }).click();
    await expect(field(each, "予定名")).toHaveValue("打合せ");
  }
  await field(other, "予定名").fill("打合せ（延期）");
  await press(other, "保存");
  await expect(heading(other, "予定")).toBeVisible();

  await field(page, "予定名").fill("打合せ（中止）");
  await press(page, "保存");
  const conflict = page.getByRole("alertdialog", {
    name: "この記録は、先に変更されています",
  });
  await conflict.getByRole("button", { name: "編集に戻る" }).click();
  await expect(field(page, "予定名")).toHaveValue("打合せ（中止）");
  await press(page, "保存");
  await conflict.getByRole("button", { name: "最新を読み込む" }).click();
  await expect(field(page, "予定名")).toHaveValue("打合せ（延期）");
  await field(page, "予定名").fill("打合せ（再開）");
  await press(page, "保存");
  await expect(
    page.getByRole("heading", { level: 2, name: "打合せ（再開）" }),
  ).toBeVisible();

  await removeEvents();
  await context.close();
});

test("メニューは、見た目と同じ順にTabで移れる", async ({ page }) => {
  await openCalendar(page, NOW);
  const links = page.getByRole("navigation").getByRole("link");
  const names =
    test.info().project.name === "mobile"
      ? ["カレンダー", "Todo", "追加", "家計簿", "設定"]
      : ["追加", "カレンダー", "Todo", "家計簿", "設定"];
  await expect(links).toHaveText(names);

  await links.first().focus();
  const positions = [];
  for (const name of names) {
    const link = links.filter({ hasText: name });
    await expect(link).toBeFocused();
    const box = await link.boundingBox();
    positions.push((box?.x ?? 0) + (box?.y ?? 0));
    await page.keyboard.press("Tab");
  }
  expect(positions).toEqual(positions.toSorted((a, b) => a - b));
});

test("幅320pxでも、入力欄が重ならず、はみ出さない", async ({ page }) => {
  await openCalendar(page, NOW);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/events/new");
  await field(page, "繰り返し").selectOption("毎週");
  await field(page, "予定名").fill("W".repeat(101));
  await field(page, "場所").fill("長".repeat(201));
  await field(page, "メモ").fill("W".repeat(2001));
  await press(page, "保存");
  await expect(field(page, "予定名")).toBeFocused();

  const { width, boxes } = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    boxes: [
      ...document.querySelectorAll(
        "form label:not(fieldset *), form span.shrink-0, form input:not([type=radio], [type=checkbox]), form select, form textarea",
      ),
    ].map((element) => {
      const { left, right, top, bottom } = element.getBoundingClientRect();
      return { name: element.textContent, left, right, top, bottom };
    }),
  }));
  expect(width).toBe(320);
  expect(boxes.length).toBeGreaterThan(14);
  for (const [index, a] of boxes.entries()) {
    expect(a.left).toBeGreaterThanOrEqual(20);
    expect(a.right).toBeLessThanOrEqual(300);
    for (const b of boxes.slice(index + 1)) {
      const apart =
        a.right <= b.left ||
        b.right <= a.left ||
        a.bottom <= b.top ||
        b.bottom <= a.top;
      expect(apart, `${JSON.stringify(a)} ${JSON.stringify(b)}`).toBe(true);
    }
  }
  for (const name of ["開始日", "開始時刻", "予定名", "繰り返し", "メモ"]) {
    const size = await field(page, name).evaluate((element) =>
      Number.parseFloat(getComputedStyle(element).fontSize),
    );
    expect(size).toBeGreaterThanOrEqual(16);
  }
});

import { expect, type Page, test } from "@playwright/test";
import { homeHeading } from "./home";
import { headingLayout, layout } from "./layout";
import { openCalendar } from "./open-calendar";

test.use({ timezoneId: "Asia/Tokyo" });

const NOW = "2027-01-14T03:00:00Z";
const isPhone = () => test.info().project.name.startsWith("mobile");
// 同じDBを使うほかのテストの月に出ないように、幅ごとに別の年を使う。
const inYear = (monthAndDay: string) =>
  `${isPhone() ? 2081 : 2082}-${monthAndDay}`;
// カテゴリは消せないので、幅ごとに名前を分ける。
const own = (name: string) => `${name}-${isPhone() ? "m" : "d"}`;

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const heading = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true });
const bar = (page: Page, title: string) =>
  page.getByTestId("calendar-bar").filter({ hasText: title });
const day = (page: Page, date: string) =>
  page
    .getByRole("button")
    .filter({ has: page.locator(`time[datetime="${date}"]`) });
const sheet = (page: Page, name: string) =>
  page.getByRole("dialog", { name, exact: true });
const eventSaved = (page: Page) =>
  page.waitForResponse(
    (response) =>
      response.request().method() !== "GET" &&
      /\/events(\/[^/]+)?$/.test(response.url()),
  );
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test("カテゴリを足しながら予定を作ると帯がその色になり、色を変えると予定も変わる", async ({
  page,
}) => {
  const month = `/?month=${inYear("03")}`;
  const category = own("おでかけ");
  await openCalendar(page, NOW, month);
  const before = {
    ...(await layout(page)),
    ...(await headingLayout(page)),
  };
  await day(page, inYear("03-11")).click();
  await page.getByRole("link", { name: "この日に追加" }).click();
  await page.getByLabel("予定名").fill("温泉旅行");

  await button(page, "カテゴリ: なし").click();
  await button(page, "＋ カテゴリを追加").click();
  await expect(sheet(page, "カテゴリを追加")).toBeFocused();
  // ブラウザの「戻る」で、選ぶ画面に戻る。
  await page.goBack();
  await expect(sheet(page, "カテゴリ")).toBeVisible();
  await expect(button(page, "＋ カテゴリを追加")).toBeFocused();
  await button(page, "＋ カテゴリを追加").click();
  await page.getByRole("radio", { name: "水色", exact: true }).check();
  await page.getByLabel("名前").fill(category);
  await page.keyboard.press("Enter");

  await expect(button(page, `カテゴリ: ${category}`)).toBeFocused();
  await expect(page.getByLabel("予定名")).toHaveValue("温泉旅行");
  const saved = eventSaved(page);
  await button(page, "保存").click();
  expect((await saved).status()).toBe(201);
  await expect(page.getByRole("dialog")).toContainText(category);
  await page.keyboard.press("Escape");
  await expect(bar(page, "温泉旅行")).toHaveCSS(
    "background-color",
    "rgb(198, 236, 253)",
  );
  // 予定が増えても、カレンダーの位置と大きさは変わらない。
  expect({ ...(await layout(page)), ...(await headingLayout(page)) }).toEqual(
    before,
  );

  await page.goto("/settings/categories");
  await page.getByRole("link", { name: category }).click();
  await page.getByRole("radio", { name: "赤", exact: true }).check();
  const changed = page.waitForResponse(
    (response) =>
      response.request().method() === "PUT" &&
      response.url().includes("/categories/"),
  );
  await button(page, "保存").click();
  await changed;
  await expect(heading(page, "カテゴリ")).toBeVisible();
  await page.goto(month);
  await expect(bar(page, "温泉旅行")).toHaveCSS(
    "background-color",
    "rgb(255, 217, 214)",
  );

  // カテゴリを外すと、灰色になる。
  await day(page, inYear("03-11")).click();
  await page.getByRole("link", { name: /温泉旅行/ }).click();
  await page.getByRole("link", { name: "編集" }).click();
  await button(page, `カテゴリ: ${category}`).click();
  await button(page, "なし").click();
  await expect(button(page, "カテゴリ: なし")).toBeFocused();
  const removed = eventSaved(page);
  await button(page, "保存").click();
  expect((await removed).status()).toBe(200);
  await expect(heading(page, "予定")).toBeVisible();
  await page.goto(month);
  await expect(homeHeading(page)).toBeVisible();
  await expect(bar(page, "温泉旅行")).toHaveCSS(
    "background-color",
    "rgb(236, 236, 236)",
  );
});

test("長い名前のカテゴリでも、幅320pxで横にはみ出さない", async ({ page }) => {
  await openCalendar(page, NOW);
  await page.setViewportSize({ width: 320, height: 568 });
  const name = `${"W".repeat(18)}-${isPhone() ? "m" : "d"}`;
  await page.goto("/events/new");
  await button(page, "カテゴリ: なし").click();
  await button(page, "＋ カテゴリを追加").click();
  await page.getByLabel("名前").fill(name);
  // スクロールすれば、保存まで届く。
  const save = sheet(page, "カテゴリを追加").getByRole("button", {
    name: "保存",
  });
  await save.scrollIntoViewIfNeeded();
  await expect(save).toBeInViewport({ ratio: 1 });
  await save.click();

  const row = button(page, `カテゴリ: ${name}`);
  await expect(row).toBeFocused();
  expect((await row.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await row.click();
  // ほかのテストのカテゴリもあるので、スクロールしてから確かめる。
  const choice = sheet(page, "カテゴリ").getByRole("button", { name });
  await choice.scrollIntoViewIfNeeded();
  await expect(choice).toBeInViewport({ ratio: 1 });
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});

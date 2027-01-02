import { expect, type Page, test } from "@playwright/test";
import { createEvents } from "./create-events";
import { homeHeading } from "./home";
import { headingLayout, layout } from "./layout";
import { openCalendar } from "./open-calendar";

const NOW = "2027-01-14T03:00:00Z";

const day = (page: Page, date: string) =>
  page
    .getByRole("button", { includeHidden: true })
    .filter({ has: page.locator(`time[datetime="${date}"]`) });
const wholeLayout = async (page: Page) => ({
  ...(await layout(page)),
  ...(await headingLayout(page)),
  scroll: await page.evaluate(() => [window.scrollX, window.scrollY]),
});

test("Tabで1つのマスに止まり、矢印キーで月をまたいで日付を開き、閉じると戻る", async ({
  page,
  browserName,
}) => {
  await openCalendar(page, NOW);
  await expect(page.getByTestId("month-summary")).toContainText(/予定\d+件/);
  const first = await wholeLayout(page);

  // SafariのTabは、初めの設定ではボタンに止まらない。
  if (browserName === "webkit") {
    await day(page, "2027-01-14").focus();
  } else {
    await page
      .getByRole("group", { name: "表示する内容" })
      .getByRole("radio", { name: "カレンダー" })
      .focus();
    await page.keyboard.press("Tab");
    await expect(day(page, "2027-01-14")).toBeFocused();
    // 次のTabでは、表の外に出る。
    await page.keyboard.press("Tab");
    await expect(page.getByRole("grid").locator(":focus")).toHaveCount(0);
    await page.keyboard.press("Shift+Tab");
  }
  await expect(day(page, "2027-01-14")).toBeFocused();

  for (const [key, date, month] of [
    ["ArrowLeft", "2027-01-13", "2027年1月"],
    ["End", "2027-01-16", "2027年1月"],
    ["ArrowDown", "2027-01-23", "2027年1月"],
    ["PageDown", "2027-02-23", "2027年2月"],
    ["PageUp", "2027-01-23", "2027年1月"],
    ["Home", "2027-01-17", "2027年1月"],
    // 1月の表は12月27日から始まる。
    ["ArrowUp", "2027-01-10", "2027年1月"],
    ["ArrowUp", "2027-01-03", "2027年1月"],
    ["ArrowUp", "2026-12-27", "2027年1月"],
    ["ArrowUp", "2026-12-20", "2026年12月"],
  ] as const) {
    await page.keyboard.press(key);
    await expect(day(page, date)).toBeFocused();
    await expect(homeHeading(page)).toHaveText(month);
    expect(await wholeLayout(page)).toEqual(first);
  }

  const sheet = page.getByRole("dialog");
  // 月が変わるのを待たずに押しても、移る先の日を開く。
  await page.keyboard.press("PageUp");
  await page.keyboard.press("Enter");
  await expect(sheet).toHaveAccessibleName("11月20日(金)");
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(day(page, "2026-11-20")).toBeFocused();
  await expect(homeHeading(page)).toHaveText("2026年11月");
});

test("予定を読み終わらないまま押し続けても、フォーカスを失わず、離すと止まる", async ({
  page,
}) => {
  await openCalendar(page, NOW);
  const release = Promise.withResolvers<void>();
  await page.route("**/events?*", async (route) => {
    await release.promise;
    await route.continue();
  });
  await day(page, "2027-01-14").focus();
  // 描き直しのたびに、フォーカスが表の中にあるかを記録する。
  await page.evaluate(() => {
    const lost: string[] = [];
    Object.assign(window, { lost });
    const check = () => {
      const element = document.activeElement;
      if (!element?.closest('[role="grid"]')) lost.push(String(element));
    };
    new MutationObserver(check).observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    const everyFrame = () => {
      check();
      requestAnimationFrame(everyFrame);
    };
    everyFrame();
  });

  // 2回目からは、押し続けたときのkeydownになる。
  for (let count = 0; count < 40; count++) {
    await page.keyboard.down("ArrowDown");
  }
  await page.keyboard.up("ArrowDown");

  // 40週後。
  await expect(day(page, "2027-10-21")).toBeFocused();
  await expect(homeHeading(page)).toHaveText("2027年10月");
  release.resolve();
  await expect(page.getByTestId("month-summary")).toContainText(/予定\d+件/);
  await expect(day(page, "2027-10-21")).toBeFocused();
  expect(
    await page.evaluate(() => (window as unknown as { lost: string[] }).lost),
  ).toEqual([]);
});

test("何日も続く予定の帯が重なっても、フォーカスの枠は途切れず、マスの大きさも変わらない", async ({
  page,
}) => {
  // 同じDBを使うほかのテストの月に出ないように、幅ごとに別の年を使う。
  const years: Record<string, number> = {
    mobile: 2056,
    desktop: 2057,
    webkit: 2058,
  };
  const year = years[test.info().project.name];
  if (!year) throw new Error("このプロジェクトで使う年がありません");
  // 予定が前後に6日ずつ以上続くので、どの曜日でも、帯がマスの両端を越える。
  const date = `${year}-05-16`;
  await openCalendar(page, NOW, `/?month=${year}-05`);
  const removeEvents = await createEvents(page, [
    { title: "旅行", startDate: `${year}-05-10`, endDate: `${year}-05-24` },
  ]);
  await page.reload();
  await expect(page.getByTestId("calendar-bar").first()).toBeVisible();
  const before = await wholeLayout(page);

  await day(page, date).focus();
  // キーで移ったときの枠にする。
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowLeft");
  await expect(day(page, date)).toBeFocused();
  expect(await wholeLayout(page)).toEqual(before);

  // 枠の左右の辺の、帯と重なる高さの色。
  const cell = await day(page, date).boundingBox();
  if (!cell) throw new Error("マスがありません");
  const bars = await page
    .getByTestId("calendar-bar")
    .evaluateAll((elements) =>
      elements.map((element) => element.getBoundingClientRect().toJSON()),
    );
  const bar = bars.find(({ y }) => y > cell.y && y < cell.y + cell.height);
  const image = (await page.screenshot({ clip: cell })).toString("base64");
  const isRing = await page.evaluate(
    async ({ image, y }) => {
      const bytes = Uint8Array.from(atob(image), (c) => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes]));
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext("2d");
      context?.drawImage(bitmap, 0, 0);
      // 帯は灰色なので、青みがあれば枠の色とみなす。
      return Array.from({ length: bitmap.width }, (_, x) => {
        const [red = 0, , blue = 0] =
          context?.getImageData(x, y, 1, 1).data ?? [];
        return blue - red > 100;
      });
    },
    { image, y: Math.round(bar.y + bar.height / 2 - cell.y) },
  );
  // マスの幅が整数ではないので、端の数pxの中に枠の色があるかを見る。
  expect(isRing.slice(0, 4)).toContain(true);
  expect(isRing.slice(-4)).toContain(true);
  await removeEvents();
});

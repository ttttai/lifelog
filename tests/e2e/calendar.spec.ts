import { expect, type Page, test } from "@playwright/test";
import { homeHeading } from "./home";
import { ensureGroup, logIn } from "./login";

const SIZES = [
  { width: 375, height: 667 },
  { width: 375, height: 812 },
  { width: 1280, height: 800 },
];

// 時計を固定してから、カレンダーを開く。
async function openCalendar(page: Page, now: string, path = "/") {
  await page.clock.setFixedTime(new Date(now));
  await page.goto("/");
  await logIn(page);
  await ensureGroup(page);
  await page.goto(path);
  await expect(homeHeading(page)).toBeVisible();
}

for (const size of SIZES) {
  test(`${size.width}×${size.height}で、スクロールせずに同じ大きさの6週が見える`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openCalendar(page, "2026-12-29T03:00:00Z");

    const scrollSize = await page.evaluate(() => {
      const { scrollWidth, scrollHeight } = document.documentElement;
      return { scrollWidth, scrollHeight };
    });
    expect(scrollSize).toEqual({
      scrollWidth: size.width,
      scrollHeight: size.height,
    });

    const cells = page.getByRole("cell");
    await expect(cells).toHaveCount(42);
    const boxes = await cells.evaluateAll((elements) =>
      elements.map((element) => element.getBoundingClientRect().toJSON()),
    );
    for (const side of ["width", "height"] as const) {
      const values = boxes.map((box) => box[side]);
      expect(Math.max(...values) - Math.min(...values)).toBeLessThanOrEqual(1);
    }
    // 曜日は固定の高さで、その下からすぐ最初の週が始まる。
    const weekday = await page.getByRole("columnheader").first().boundingBox();
    const table = await page.getByRole("table").boundingBox();
    expect(boxes[0].top - (table?.y ?? 0)).toBeLessThanOrEqual(
      (size.width < 768 ? 20 : 24) + 1,
    );
    expect(weekday?.y).toBeCloseTo(table?.y ?? 0, 0);
    // 下のメニューがある幅では、その上に収まる。
    const menu = await page
      .getByRole("navigation", { name: "メニュー" })
      .boundingBox();
    const limit = size.width < 768 ? (menu?.y ?? 0) : size.height;
    expect(Math.abs(boxes[41].bottom - limit)).toBeLessThanOrEqual(1);
  });
}

test("今日に印が付き、祝日と日曜は赤、土曜は青になる", async ({ page }) => {
  await openCalendar(page, "2027-01-14T03:00:00Z");

  await expect(homeHeading(page)).toHaveText("2027年1月");
  await expect(page.locator('time[aria-current="date"]')).toHaveAttribute(
    "datetime",
    "2027-01-14",
  );
  const color = (date: string) => page.locator(`time[datetime="${date}"]`);
  await expect(color("2027-01-11")).toHaveCSS("color", "rgb(220, 38, 38)");
  await expect(color("2027-01-10")).toHaveCSS("color", "rgb(220, 38, 38)");
  await expect(color("2027-01-09")).toHaveCSS("color", "rgb(37, 99, 235)");
  await expect(page.getByTitle("成人の日")).toContainText("11");
});

test("URLの月を表示し、設定から戻っても変わらない", async ({ page }) => {
  await openCalendar(page, "2026-12-29T03:00:00Z", "/?month=2026-02");
  await expect(homeHeading(page)).toHaveText("2026年2月");

  const menu = page.getByRole("navigation", { name: "メニュー" });
  await menu.getByRole("link", { name: "設定" }).click();
  await expect(page).toHaveURL("/settings?month=2026-02");
  await menu.getByRole("link", { name: "カレンダー" }).click();

  await expect(homeHeading(page)).toHaveText("2026年2月");
});

test.describe("日本以外の時間帯の端末", () => {
  test.use({ timezoneId: "America/Los_Angeles" });

  test("日本の日付で、当月と今日を決める", async ({ page }) => {
    // 端末では12月31日の7時半、日本では1月1日の0時半。
    await openCalendar(page, "2026-12-31T15:30:00Z");

    expect(await page.evaluate(() => new Date().getDate())).toBe(31);
    await expect(homeHeading(page)).toHaveText("2027年1月");
    await expect(page.locator('time[aria-current="date"]')).toHaveAttribute(
      "datetime",
      "2027-01-01",
    );
  });
});

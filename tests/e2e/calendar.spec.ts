import { type CDPSession, expect, type Page, test } from "@playwright/test";
import { homeHeading } from "./home";
import { headingLayout, layout } from "./layout";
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

test.describe("月の移動", () => {
  test.use({ hasTouch: true });

  const button = (page: Page, name: string) =>
    page.getByRole("button", { name, exact: true });
  const wholeLayout = async (page: Page) => ({
    ...(await layout(page)),
    ...(await headingLayout(page)),
  });

  test("矢印と「今日」で移動しても、何も動かない", async ({ page }) => {
    await openCalendar(page, "2026-12-29T03:00:00Z");
    const first = await wholeLayout(page);
    expect(first.cells).toHaveLength(42);
    for (const box of first.buttons) {
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    }

    // 月が1桁の9月と、2桁の月をまたぐ。
    for (const month of ["11月", "10月", "9月"]) {
      // WebKitはクリックでボタンにフォーカスを移さないので、キーボードで押す。
      await button(page, "前の月").press("Enter");
      await expect(homeHeading(page)).toHaveText(`2026年${month}`);
      await expect(button(page, "前の月")).toBeFocused();
      expect(await wholeLayout(page)).toEqual(first);
    }
    await expect(page).toHaveURL("/?month=2026-09");
    await button(page, "今日").click();
    await expect(homeHeading(page)).toHaveText("2026年12月");
    await expect(page).toHaveURL("/");
    expect(await wholeLayout(page)).toEqual(first);

    await button(page, "次の月").press("Enter");
    await expect(homeHeading(page)).toHaveText("2027年1月");
    await expect(button(page, "次の月")).toBeFocused();
    expect(await wholeLayout(page)).toEqual(first);
  });

  test("矢印を素早く2回タップすると2か月進み、画面は拡大しない", async ({
    page,
  }) => {
    await openCalendar(page, "2026-12-29T03:00:00Z");
    const box = await button(page, "次の月").boundingBox();
    if (!box) throw new Error("矢印がありません");
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];

    await page.touchscreen.tap(x, y);
    await page.touchscreen.tap(x, y);

    await expect(homeHeading(page)).toHaveText("2027年2月");
    expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1);
    await expect(button(page, "次の月")).toHaveCSS(
      "touch-action",
      "manipulation",
    );
  });

  test("表示できる端の月では、その先へ進めない", async ({ page }) => {
    await openCalendar(page, "2026-12-29T03:00:00Z", "/?month=2099-12");
    const next = button(page, "次の月");
    await expect(next).toHaveAttribute("aria-disabled", "true");

    await next.press("Enter");

    await expect(next).toBeFocused();
    await expect(homeHeading(page)).toHaveText("2099年12月");
    await expect(page).toHaveURL("/?month=2099-12");
  });

  // fingersは指ごとの動き始め。すべての指を同じだけ動かして離す。
  const fingerDrag =
    (devtools: CDPSession) =>
    async (
      fingers: { x: number; y: number }[],
      move: { x: number; y: number },
      end: "touchEnd" | "touchCancel" = "touchEnd",
    ) => {
      const points = (step: number) =>
        fingers.map(({ x, y }, id) => ({
          id,
          x: x + (move.x * step) / 5,
          y: y + (move.y * step) / 5,
        }));
      await devtools.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: points(0),
      });
      for (let step = 1; step <= 5; step++) {
        await devtools.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: points(step),
        });
      }
      await devtools.send("Input.dispatchTouchEvent", {
        type: end,
        touchPoints: [],
      });
    };

  test("指のスワイプで移動し、ほかの指の動きでは移動しない", async ({
    page,
    browserName,
  }) => {
    // 指を動かす操作は、ChromiumのDevTools Protocolでしか送れない。
    test.skip(browserName !== "chromium");
    await openCalendar(page, "2026-12-29T03:00:00Z");
    const first = await wholeLayout(page);
    const table = await page.getByRole("table").boundingBox();
    if (!table) throw new Error("表がありません");
    const center = { x: table.x + table.width / 2, y: table.y + 200 };
    const drag = fingerDrag(await page.context().newCDPSession(page));
    await page.evaluate(() => {
      document.addEventListener("click", () => {
        document.body.dataset.clicked = "true";
      });
    });
    // タップはclickになる。スワイプの直後は、勢いを止める操作とみなされることがあるので先に確かめる。
    const body = page.locator("body");
    await page.touchscreen.tap(center.x, center.y);
    await expect(body).toHaveAttribute("data-clicked", "true");
    await body.evaluate((element) => {
      delete element.dataset.clicked;
    });

    await drag([center], { x: -120, y: 10 });
    await expect(homeHeading(page)).toHaveText("2027年1月");
    expect(await wholeLayout(page)).toEqual(first);
    await drag([center], { x: 120, y: -10 });
    await expect(homeHeading(page)).toHaveText("2026年12月");
    expect(await wholeLayout(page)).toEqual(first);
    // スワイプは、マスのタップにならない。
    await expect(body).not.toHaveAttribute("data-clicked");

    // 縦の動き、2本の指、取り消し、画面の左端からの動き。
    await drag([center], { x: -60, y: -150 });
    await drag([center, { x: center.x, y: center.y + 100 }], {
      x: -120,
      y: 0,
    });
    await drag([center], { x: -120, y: 0 }, "touchCancel");
    // PCの幅では表が左端にないので、表の外からの動きになる。
    await drag([{ x: 10, y: center.y }], { x: 150, y: 0 });
    // マウスのドラッグ。
    await page.mouse.move(center.x, center.y);
    await page.mouse.down();
    await page.mouse.move(center.x - 120, center.y);
    await page.mouse.up();
    // 最後に1回だけ進むことで、ここまでの操作で動いていないことを確かめる。
    await drag([center], { x: -120, y: 0 });
    await expect(homeHeading(page)).toHaveText("2027年1月");
    expect(await wholeLayout(page)).toEqual(first);
  });

  test("拡大した画面では、1本の指で画面を動かし、月は変えない", async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== "chromium");
    await openCalendar(page, "2026-12-29T03:00:00Z");
    const devtools = await page.context().newCDPSession(page);
    const drag = fingerDrag(devtools);
    const zoom = (pageScaleFactor: number) =>
      devtools.send("Emulation.setPageScaleFactor", { pageScaleFactor });
    const offsetLeft = () =>
      page.evaluate(() => window.visualViewport?.offsetLeft ?? 0);
    // 指で横に動かせる範囲を持つ、カレンダーを囲む要素。
    const area = page.getByRole("table").locator("xpath=../..");
    const size = page.viewportSize();
    if (!size) throw new Error("画面の大きさがありません");
    // 拡大してもしなくても、カレンダーの上になる画面の位置。
    const start = { x: size.width * 0.7, y: 500 };

    await zoom(2);
    await expect(area).toHaveCSS("touch-action", "manipulation");
    const before = await offsetLeft();
    await drag([start], { x: -120, y: 0 });

    await expect.poll(offsetLeft).toBeGreaterThan(before);
    await expect(homeHeading(page)).toHaveText("2026年12月");

    await zoom(1);
    await expect(area).toHaveCSS("touch-action", "pan-y pinch-zoom");
    await drag([start], { x: -120, y: 0 });
    // 拡大中の操作で進んでいたら、2027年2月になる。
    await expect(homeHeading(page)).toHaveText("2027年1月");
  });
});

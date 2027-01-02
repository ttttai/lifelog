import { expect, type Locator, type Page, test } from "@playwright/test";
import { createEvents } from "./create-events";
import { createTodos } from "./create-todos";
import { createTransactions } from "./create-transactions";
import { homeHeading } from "./home";
import { headingLayout, layout } from "./layout";
import { openCalendar } from "./open-calendar";
import { scrolledToEnd } from "./scrolled-to-end";
import { skipRetryWaits } from "./skip-retry-waits";
import { fingerDrag } from "./touch";

const SIZES = [
  { width: 375, height: 667 },
  { width: 375, height: 812 },
  { width: 1280, height: 800 },
];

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

    const cells = page.getByRole("gridcell");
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
    const table = await page.getByRole("grid").boundingBox();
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

test("カレンダーだけ、画面全体を上下に引っ張れない", async ({ page }) => {
  // 引っ張る動きはiOSでしか起きないので、止める指定があることを確かめる。
  const html = page.locator("html");
  const menu = page.getByRole("navigation", { name: "メニュー" });
  await openCalendar(page, "2026-12-29T03:00:00Z");
  await expect(html).toHaveCSS("overscroll-behavior-y", "none");

  await menu.getByRole("link", { name: "Todo" }).click();
  await expect(html).toHaveCSS("overscroll-behavior-y", "auto");

  await menu.getByRole("link", { name: "カレンダー" }).click();
  await expect(html).toHaveCSS("overscroll-behavior-y", "none");
});

test("今日に印が付き、祝日と日曜は赤、土曜は青になる", async ({ page }) => {
  await openCalendar(page, "2027-01-14T03:00:00Z");

  await expect(homeHeading(page)).toHaveText("2027年1月");
  await expect(page.locator('[aria-current="date"] time')).toHaveAttribute(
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

test("スマホの下のメニューは、選んでいる項目だけを灰色の背景で囲む", async ({
  page,
}) => {
  await openCalendar(page, "2026-12-29T03:00:00Z");
  const menu = page.getByRole("navigation", { name: "メニュー" });
  // 背景のある項目。
  const marked = () =>
    menu.getByRole("link").evaluateAll((links) =>
      links.flatMap((link) => {
        const style = getComputedStyle(link, "::before");
        if (style.content === "none") return [];
        const text = document.createRange();
        text.selectNodeContents(link);
        return [
          {
            name: link.textContent,
            color: style.backgroundColor,
            width: Number.parseFloat(style.width),
            height: Number.parseFloat(style.height),
            fits:
              text.getBoundingClientRect().width <=
              Number.parseFloat(style.width),
          },
        ];
      }),
    );
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 812 });
    for (const pressed of ["Todo", "資産管理", "設定", "カレンダー"]) {
      await menu.getByRole("link", { name: pressed }).click();
      // カレンダーを開くと、押すと切り替わる先の名前に変わる。
      const name = pressed === "カレンダー" ? "家計簿" : pressed;
      await expect(menu.locator("[aria-current=page]")).toHaveText(name);
      expect(await marked()).toEqual([
        {
          name,
          color: "rgb(229, 231, 235)",
          width: width / 5 - 6,
          height: 54,
          fits: true,
        },
      ]);
    }
  }
  // PCの左のメニューは、別の見た目にしている。
  await page.setViewportSize({ width: 1280, height: 800 });
  expect(await marked()).toEqual([]);
});

test.describe("日本以外の時間帯の端末", () => {
  test.use({ timezoneId: "America/Los_Angeles" });

  test("日本の日付で、当月と今日を決める", async ({ page }) => {
    // 端末では12月31日の7時半、日本では1月1日の0時半。
    await openCalendar(page, "2026-12-31T15:30:00Z");

    expect(await page.evaluate(() => new Date().getDate())).toBe(31);
    await expect(homeHeading(page)).toHaveText("2027年1月");
    await expect(page.locator('[aria-current="date"] time')).toHaveAttribute(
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

  test("指のスワイプで移動し、ほかの指の動きでは移動しない", async ({
    page,
    browserName,
  }) => {
    // 指を動かす操作は、ChromiumのDevTools Protocolでしか送れない。
    test.skip(browserName !== "chromium");
    await openCalendar(page, "2026-12-29T03:00:00Z");
    const first = await wholeLayout(page);
    const table = await page.getByRole("grid").boundingBox();
    if (!table) throw new Error("表がありません");
    const center = { x: table.x + table.width / 2, y: table.y + 200 };
    const drag = fingerDrag(await page.context().newCDPSession(page));
    const sheet = page.getByRole("dialog");
    // 離した後に動いている間だけ、隣の月の表がある。
    const settledLayout = async () => {
      await expect(page.locator("[inert] table")).toHaveCount(0);
      return wholeLayout(page);
    };
    // タップでは日付が開く。スワイプの直後は、勢いを止める操作とみなされることがあるので先に確かめる。
    await page.touchscreen.tap(center.x, center.y);
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();

    await drag([center], { x: -120, y: 10 });
    await expect(homeHeading(page)).toHaveText("2027年1月");
    expect(await settledLayout()).toEqual(first);
    await drag([center], { x: 120, y: -10 });
    await expect(homeHeading(page)).toHaveText("2026年12月");
    expect(await settledLayout()).toEqual(first);
    // スワイプでは、日付を開かない。
    await expect(sheet).toBeHidden();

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
    expect(await settledLayout()).toEqual(first);
  });

  for (const view of ["予定", "家計簿"]) {
    test(`${view}の表が指に付いて動き、足りなければ元の位置に戻る`, async ({
      page,
      browserName,
    }) => {
      test.skip(browserName !== "chromium");
      await openCalendar(
        page,
        "2026-12-29T03:00:00Z",
        view === "家計簿" ? "/?view=account-book" : "/",
      );
      const first = await wholeLayout(page);
      const table = await page.getByRole("grid").boundingBox();
      if (!table) throw new Error("表がありません");
      const devtools = await page.context().newCDPSession(page);
      const touch = (type: "touchStart" | "touchMove" | "touchEnd", x = 0) =>
        devtools.send("Input.dispatchTouchEvent", {
          type,
          touchPoints:
            type === "touchEnd"
              ? []
              : [{ x: table.x + table.width / 2 + x, y: table.y + 200 }],
        });
      const left = async () => (await page.getByRole("grid").boundingBox())?.x;
      const january = page.locator("[inert]").filter({
        has: page.getByText("2027年1月"),
      });

      await touch("touchStart");
      // 動き始めの何pxかは、ブラウザがタップかもしれないとみて知らせない。
      await touch("touchMove", -20);
      await expect(january).toBeAttached();
      const before = (await left()) ?? 0;
      await touch("touchMove", -45);
      // 指と同じだけ動き、隣の月がすぐ右に続く。
      await expect.poll(left).toBeCloseTo(before - 25, 0);
      expect((await january.boundingBox())?.x).toBeCloseTo(
        before - 25 + table.width,
        0,
      );
      await touch("touchEnd");

      await expect(january).toHaveCount(0);
      expect(await wholeLayout(page)).toEqual(first);
      await expect(homeHeading(page)).toHaveText("2026年12月");
      await expect(page.getByRole("dialog")).toBeHidden();
    });
  }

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
    const area = page.getByRole("grid").locator("xpath=../../..");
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

test.describe("予定", () => {
  // 同じDBを使うほかのテストの月に出ないように、幅ごとに別の年を使う。
  const years: Record<string, number> = {
    mobile: 2041,
    desktop: 2042,
    webkit: 2043,
  };
  const inYear = (monthAndDay: string) => {
    const year = years[test.info().project.name];
    if (!year) throw new Error("このプロジェクトで使う年がありません");
    return `${year}-${monthAndDay}`;
  };

  const bars = (page: Page) => page.getByTestId("calendar-bar");
  const summary = (page: Page) => page.getByTestId("month-summary");
  const wholeLayout = async (page: Page) => ({
    ...(await layout(page)),
    ...(await headingLayout(page)),
    scroll: await page.evaluate(() => {
      const { scrollWidth, scrollHeight } = document.documentElement;
      return { scrollWidth, scrollHeight };
    }),
  });

  test("1日に10件と100文字の予定名があっても、何も動かない", async ({
    page,
  }) => {
    const month = inYear("05");
    await openCalendar(page, "2026-12-29T03:00:00Z", `/?month=${month}`);
    const before: unknown[] = [];
    // 横向きのスマホでは、段が1つも入らない。
    const sizes = [
      ...SIZES.map((size) => ({ ...size, noLanes: false })),
      { width: 667, height: 375, noLanes: true },
      { width: 812, height: 375, noLanes: true },
      { width: 932, height: 430, noLanes: true },
    ];
    for (const size of sizes) {
      await page.setViewportSize(size);
      await expect(summary(page)).toContainText("予定0件");
      before.push(await wholeLayout(page));
    }

    const removeEvents = await createEvents(page, [
      ...Array.from({ length: 10 }, (_, i) => ({
        title: `${i}${"長".repeat(99)}`,
        startDate: `${month}-15`,
        mine: i % 2 === 0,
      })),
      { title: "W".repeat(100), startDate: `${month}-20` },
    ]);
    await page.reload();
    await expect(summary(page)).toContainText("予定11件");

    const boxOf = async (locator: Locator) => {
      const box = await locator.boundingBox({ timeout: 1_000 });
      if (!box) throw new Error("表示されていません");
      const { x, y, width, height } = box;
      return { left: x, right: x + width, top: y, bottom: y + height };
    };
    const more = page.getByTestId("calendar-more");
    for (const [index, { noLanes, ...size }] of sizes.entries()) {
      await page.setViewportSize(size);
      // 15日の省略した件数と、段がないときだけ出る20日の件数。
      await expect(more).toHaveCount(noLanes ? 2 : 1);
      expect(await wholeLayout(page)).toEqual(before[index]);

      // 帯も件数も、その日のマスからはみ出さない。
      // 大きさを変えた後、段の数が決まるまでは、測っている間に帯が増えたり減ったりする。
      await expect(async () => {
        const shown = { 15: 0, 20: 0 };
        for (const day of [15, 20] as const) {
          const date = page.locator(`time[datetime="${month}-${day}"]`);
          const cell = await boxOf(
            page.getByRole("gridcell").filter({ has: date }),
          );
          for (const item of await bars(page).or(more).all()) {
            const box = await boxOf(item);
            const center = {
              x: (box.left + box.right) / 2,
              y: (box.top + box.bottom) / 2,
            };
            if (
              center.x < cell.left ||
              center.x > cell.right ||
              center.y < cell.top ||
              center.y > cell.bottom
            ) {
              continue;
            }
            expect(box.left).toBeGreaterThanOrEqual(cell.left - 1);
            expect(box.right).toBeLessThanOrEqual(cell.right + 1);
            expect(box.top).toBeGreaterThanOrEqual(cell.top);
            expect(box.bottom).toBeLessThanOrEqual(cell.bottom + 1);
            const text = (await item.textContent()) ?? "";
            if (!text.startsWith("+")) {
              shown[day] += 1;
              continue;
            }
            shown[day] += Number(text);
            // 件数は切れず、日付にも重ならない。
            expect(
              await item.evaluate((e) => e.scrollWidth - e.clientWidth),
            ).toBe(0);
            const number = await boxOf(date);
            expect(
              box.left >= number.right || box.top >= number.bottom - 1,
            ).toBe(true);
          }
        }
        expect(shown).toEqual({ 15: 10, 20: 1 });
      }).toPass({ timeout: 10_000 });
      if (noLanes) {
        await expect(bars(page)).toHaveCount(0);
        await expect(more).toHaveText(["+10", "+1"]);
      }
    }
    await removeEvents();
  });

  test("月と週をまたぐ予定が続いて出て、下のマスを押せる", async ({ page }) => {
    // 10月の最後の週の途中から、11月の2週目まで。
    const [october, november] = [inYear("10"), inYear("11")];
    await openCalendar(page, "2026-12-29T03:00:00Z");
    const removeEvents = await createEvents(page, [
      {
        title: "長い旅行",
        startDate: `${october}-20`,
        endDate: `${november}-12`,
      },
    ]);
    const days = (from: string, to: string) =>
      page.locator("time").evaluateAll(
        (times, [from, to]) =>
          times
            .filter((time) => {
              const date = time.getAttribute("datetime") ?? "";
              return date >= from && date <= to;
            })
            .map((time) => {
              const cell = time.closest("td")?.getBoundingClientRect();
              return { left: cell?.left ?? 0, right: cell?.right ?? 0 };
            }),
        [from, to] as const,
      );

    for (const month of [october, november]) {
      await page.goto(`/?month=${month}`);
      await expect(summary(page)).toContainText("予定1件");
      // 出ている帯の幅の合計は、予定がかかるマスの幅の合計とほぼ同じになる。
      const widths = await bars(page).evaluateAll((elements) =>
        elements.map((element) => element.getBoundingClientRect().width),
      );
      // 11月1日が日曜の年は、11月の表では2週にかかる。
      expect(widths.length).toBeGreaterThanOrEqual(2);
      const cells = await days(`${october}-20`, `${november}-12`);
      const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
      const covered = sum(cells.map(({ left, right }) => right - left));
      expect(Math.abs(sum(widths) - covered)).toBeLessThan(10);

      // 帯の上を押しても、下のマスに届く。
      const name = await bars(page)
        .first()
        .evaluate((element) => {
          const { x, y, width, height } = element.getBoundingClientRect();
          return document
            .elementFromPoint(x + width / 2, y + height / 2)
            ?.closest("button")
            ?.getAttribute("aria-label");
        });
      expect(name).toContain("予定1件");
    }
    await removeEvents();
  });

  test("読み込み中も失敗しても、カレンダーは動かない", async ({ page }) => {
    await openCalendar(page, "2026-12-29T03:00:00Z", `/?month=${inYear("08")}`);
    await expect(summary(page)).toContainText("予定0件");
    const todos = summary(page).getByText("未完了のTodo");
    const wholeWithTodos = async () => ({
      ...(await wholeLayout(page)),
      todos: await todos.boundingBox(),
    });
    const first = await wholeWithTodos();

    // 失敗は、再試行がすべて終わってから伝わる。
    const expectFailed = async () => {
      const alert = page.getByRole("alert");
      const message = "サーバーにつながりません";
      await skipRetryWaits(page, alert.filter({ hasText: message }));
      await expect(alert).toHaveText(message);
    };
    let offline = true;
    for (const path of ["events", "todos/due"]) {
      await page.route(`**/api/groups/*/${path}?*`, (route) =>
        offline ? route.abort() : route.continue(),
      );
    }
    await page.reload();
    await expect(summary(page)).toHaveText("予定–件未完了のTodo–件");
    expect(await wholeWithTodos()).toEqual(first);
    await expectFailed();
    expect(await wholeWithTodos()).toEqual(first);

    // 試し直している間、知らせは文だけが変わり、大きさは変わらない。
    const retry = page.getByRole("button", { name: "もう一度試す" });
    const notice = page.getByRole("alert").locator("xpath=..");
    const noticeBox = await notice.boundingBox();
    await retry.click();
    await expect(page.getByRole("alert")).toHaveText(
      "もう一度読み込んでいます",
    );
    expect(await notice.boundingBox()).toEqual(noticeBox);
    await expectFailed();

    offline = false;
    await retry.click();
    await expect(page.getByRole("alert")).toBeHidden();
    await expect(summary(page)).toContainText("予定0件");
    expect(await wholeWithTodos()).toEqual(first);
  });
});

test.describe("Todo", () => {
  // 同じDBを使うほかのテストの月に出ないように、幅ごとに別の年を使う。
  const years: Record<string, number> = {
    mobile: 2071,
    desktop: 2072,
    webkit: 2073,
  };
  const inYear = (monthAndDay: string) => {
    const year = years[test.info().project.name];
    if (!year) throw new Error("このプロジェクトで使う年がありません");
    return `${year}-${monthAndDay}`;
  };

  const marks = (page: Page) => page.getByTestId("calendar-todo");
  const summary = (page: Page) => page.getByTestId("month-summary");
  const sheet = (page: Page) => page.getByRole("dialog");
  const settled = (page: Page) =>
    sheet(page).evaluate((element) =>
      Promise.all(element.getAnimations().map(({ finished }) => finished)),
    );
  const openDay = (page: Page, date: string) =>
    page
      .getByRole("gridcell")
      .filter({ has: page.locator(`time[datetime="${date}"]`) })
      .getByRole("button")
      .click();
  const wholeLayout = async (page: Page) => ({
    ...(await layout(page)),
    ...(await headingLayout(page)),
    scroll: await page.evaluate(() => {
      const { scrollWidth, scrollHeight } = document.documentElement;
      return { scrollWidth, scrollHeight };
    }),
  });

  let cleanUp: (() => Promise<void>)[] = [];
  test.afterEach(async ({ page }) => {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    for (const remove of cleanUp) await remove();
    cleanUp = [];
  });

  test("1日に予定5件とTodo5件があっても、何も動かない", async ({ page }) => {
    const month = inYear("05");
    const date = `${month}-15`;
    await openCalendar(page, "2026-12-29T03:00:00Z", `/?month=${month}`);
    const sizes = [
      ...SIZES.map((size) => ({ ...size, noLanes: false })),
      { width: 667, height: 375, noLanes: true },
      { width: 932, height: 430, noLanes: true },
    ];
    const before: unknown[] = [];
    for (const size of sizes) {
      await page.setViewportSize(size);
      await expect(summary(page)).toHaveText("予定0件未完了のTodo0件");
      before.push(await wholeLayout(page));
    }

    const long = "長".repeat(98);
    cleanUp = [
      await createEvents(
        page,
        Array.from({ length: 5 }, (_, i) => ({
          title: `予${i}${long}`,
          startDate: date,
          mine: i % 2 === 0,
        })),
      ),
      await createTodos(page, [
        ...Array.from({ length: 5 }, (_, i) => ({
          title: `T${i}${long}`,
          dueDate: date,
          mine: i % 2 === 0,
        })),
        // チェック欄が見える日。
        { title: `W${"W".repeat(99)}`, dueDate: `${month}-20` },
      ]),
    ];
    await page.reload();
    await expect(summary(page)).toHaveText("予定5件未完了のTodo6件");

    for (const [index, { noLanes, ...size }] of sizes.entries()) {
      await page.setViewportSize(size);
      await expect(page.getByTestId("calendar-more")).toHaveCount(
        noLanes ? 2 : 1,
      );
      expect(await wholeLayout(page)).toEqual(before[index]);
      await expect(marks(page)).toHaveCount(noLanes ? 0 : 1);
      // 出した件数と「+N」を足すと、10件になる。幅を変えると後から描き直すので、
      // 一度に読み、合うまで待つ。
      await expect
        .poll(() =>
          page.evaluate(() => {
            const [more] = document.querySelectorAll(
              "[data-testid=calendar-more]",
            );
            const shown = document.querySelectorAll(
              "[data-testid=calendar-bar]",
            ).length;
            return shown + Number(more?.textContent);
          }),
        )
        .toBe(10);
      if (noLanes) continue;
      // 名前もチェック欄も、その日のマスからはみ出さない。
      const cell = await page
        .getByRole("gridcell")
        .filter({ has: page.locator(`time[datetime="${month}-20"]`) })
        .boundingBox();
      const mark = await marks(page).boundingBox();
      if (!cell || !mark) throw new Error("表示されていません");
      expect(mark.x).toBeGreaterThanOrEqual(cell.x - 1);
      expect(mark.x + mark.width).toBeLessThanOrEqual(cell.x + cell.width + 1);
      expect(mark.y).toBeGreaterThanOrEqual(cell.y);
      expect(mark.y + mark.height).toBeLessThanOrEqual(cell.y + cell.height);
    }
  });

  test("1日の詳細で続けて押しても最後の状態になり、行もカレンダーも動かない", async ({
    page,
  }) => {
    const month = inYear("08");
    const date = `${month}-12`;
    await openCalendar(page, "2026-12-29T03:00:00Z", `/?month=${month}`);
    await expect(summary(page)).toHaveText("予定0件未完了のTodo0件");
    const first = await wholeLayout(page);
    cleanUp = [
      await createTodos(page, [
        { title: "書類", dueDate: date },
        { title: "洗剤", dueDate: date },
      ]),
    ];
    await page.reload();
    await expect(summary(page)).toContainText("未完了のTodo2件");
    const mark = marks(page).filter({ hasText: "書類" });
    await expect(mark).toHaveCSS("opacity", "1");

    await openDay(page, date);
    const box = page.getByRole("checkbox", { name: "書類を完了にする" });
    await expect(box).toBeVisible();
    await settled(page);
    const rows = () =>
      sheet(page)
        .getByRole("listitem")
        .evaluateAll((items) =>
          items.map((item) => item.getBoundingClientRect().toJSON()),
        );
    const rowsBefore = await rows();
    const sent: boolean[] = [];
    // 押すのに時間がかかっても、押し終わるまでは最初の保存を終わらせない。
    const pressed = Promise.withResolvers<void>();
    await page.route("**/completion", async (route) => {
      sent.push(route.request().postDataJSON().completed);
      await pressed.promise;
      await route.continue();
    });
    const saved = page.waitForResponse(
      (response) => response.url().endsWith("/completion") && sent.length === 2,
    );
    for (let i = 0; i < 5; i++) await box.click();

    await expect(box).toBeChecked();
    expect(await rows()).toEqual(rowsBefore);
    pressed.resolve();
    await saved;
    // 途中の分は送らない。
    expect(sent).toEqual([true, true]);
    await expect(box).toBeChecked();
    await expect(mark).toHaveCSS("opacity", "0.8");
    await expect(summary(page)).toContainText("未完了のTodo1件");
    expect(await rows()).toEqual(rowsBefore);
    expect(await wholeLayout(page)).toEqual(first);

    // 保存できない理由は、シートの中に出る。
    await page.unrouteAll({ behavior: "wait" });
    await page.route("**/completion", (route) => route.abort());
    await page.getByRole("checkbox", { name: "洗剤を完了にする" }).click();
    await expect(sheet(page).getByRole("alert")).toContainText(
      "「洗剤」を完了にできませんでした",
    );
    expect(await wholeLayout(page)).toEqual(first);

    await page.keyboard.press("Escape");
    await expect(sheet(page)).toBeHidden();
    await page.reload();
    await expect(mark).toHaveCSS("opacity", "0.8");
    await expect(summary(page)).toContainText("未完了のTodo1件");
    expect(await wholeLayout(page)).toEqual(first);
  });

  test("押したTodoを相手が削除していても、ダブルクリックで次のTodoを押さない", async ({
    page,
  }) => {
    const month = inYear("11");
    const date = `${month}-12`;
    await openCalendar(page, "2026-12-29T03:00:00Z", `/?month=${month}`);
    cleanUp = [
      await createTodos(page, [
        { title: "1つめ", dueDate: date },
        { title: "2つめ", dueDate: date },
      ]),
    ];
    await page.reload();
    await openDay(page, date);
    const box = (title: string) =>
      page.getByRole("checkbox", { name: `${title}を完了にする` });
    await expect(box("2つめ")).toBeVisible();
    await settled(page);
    const { group } = await (await page.request.get("/api/me")).json();
    const path = `/api/groups/${group.id}/todos`;
    const { todos } = await (
      await page.request.get(`${path}/due?from=${date}&to=${date}`)
    ).json();
    const first = todos.find(
      ({ title }: { title: string }) => title === "1つめ",
    );
    await page.request.delete(`${path}/${first.id}`);
    const at = await box("1つめ").boundingBox();
    if (!at) throw new Error("チェック欄がありません");
    const [x, y] = [at.x + at.width / 2, at.y + at.height / 2];

    // 1つめが消えるのを待つ間に、ダブルクリックとみなす時間を過ぎることがある。
    // 待った時間によらず、2回とも同じ時刻に押したことにする。
    await page.evaluate(() => {
      Object.defineProperty(Event.prototype, "timeStamp", { value: 1000 });
    });
    await page.mouse.click(x, y);
    await expect(sheet(page).getByRole("listitem")).toHaveCount(1);
    await page.mouse.click(x, y);

    await expect(box("2つめ")).toBeVisible();
    await expect(box("2つめ")).not.toBeChecked();
    await expect(sheet(page).getByRole("alert")).toContainText(
      "「1つめ」は削除されています",
    );
  });

  test("保存できない理由を出しても消しても、行は動かず、最後の行まで見える", async ({
    page,
  }) => {
    const month = inYear("02");
    const date = `${month}-12`;
    await openCalendar(page, "2026-12-29T03:00:00Z", `/?month=${month}`);
    cleanUp = [
      await createTodos(
        page,
        Array.from({ length: 5 }, (_, i) => ({
          title: `用事${i}`,
          dueDate: date,
        })),
      ),
    ];
    await page.route("**/completion", (route) => route.abort());
    for (const size of [...SIZES, { width: 320, height: 568 }]) {
      await page.setViewportSize(size);
      await page.goto(`/?month=${month}&day=${date}`);
      const rows = sheet(page).getByRole("listitem");
      await expect(rows).toHaveCount(5);
      // 残りを読み終えて文が消えると、シートが低くなり、行が動く。
      await expect(sheet(page).getByText("読み込み中…")).toBeHidden();
      await settled(page);
      const positions = () =>
        rows.evaluateAll((items) =>
          items.map((item) => item.getBoundingClientRect().toJSON()),
        );
      const box = (index: number) =>
        page.getByRole("checkbox", { name: `用事${index}を完了にする` });
      const alert = sheet(page).getByRole("alert");
      const before = await positions();

      await box(0).click();
      await expect(alert).toBeVisible();
      // 中が隠れず、「この日に追加」にも重ならない。
      await expect(alert).toBeInViewport({ ratio: 1 });
      const notice = await alert.locator("xpath=..").boundingBox();
      const add = await sheet(page)
        .getByRole("link", { name: "この日に追加" })
        .boundingBox();
      if (!notice || !add) throw new Error("表示されていません");
      expect(notice.y + notice.height).toBeLessThanOrEqual(add.y);
      expect(await positions()).toEqual(before);

      // 最後までスクロールすれば、最後の行は知らせより上に来る。
      const last = async () => {
        const bounds = await rows.last().boundingBox();
        return (bounds?.y ?? 0) + (bounds?.height ?? 0);
      };
      await page.mouse.move(size.width / 2, notice.y - 20);
      await page.mouse.wheel(0, 10_000);
      await scrolledToEnd(rows.last());
      expect(await last()).toBeLessThanOrEqual(notice.y);
      const scrolled = await positions();
      await sheet(page).getByRole("button", { name: "知らせを閉じる" }).click();
      await expect(alert).toBeHidden();
      expect(await positions()).toEqual(scrolled);
    }
  });

  test("保存できない理由を閉じるダブルクリックで、下にあるものを押さない。カレンダーも動かない", async ({
    page,
  }) => {
    const month = inYear("04");
    const date = `${month}-12`;
    await openCalendar(page, "2026-12-29T03:00:00Z", `/?month=${month}`);
    cleanUp = [
      await createTodos(
        page,
        Array.from({ length: 12 }, (_, i) => ({
          title: `用事${i}`,
          dueDate: date,
        })),
      ),
    ];
    await page.reload();
    await expect(marks(page)).not.toHaveCount(0);
    const before = await wholeLayout(page);
    let fail = () => {};
    await page.route("**/completion", async (route) => {
      await new Promise<void>((resolve) => {
        fail = resolve;
      });
      await route.abort();
    });
    const close = page.getByRole("button", { name: "知らせを閉じる" });
    const box = page.getByRole("checkbox", { name: "用事0を完了にする" });
    const press = async () => {
      const sent = page.waitForRequest("**/completion");
      await box.click();
      await sent;
    };

    // シートの中では、行の上に重なる。
    await openDay(page, date);
    await settled(page);
    await press();
    fail();
    await expect(close).toBeVisible();
    await close.dblclick();
    await expect(close).toBeHidden();
    await expect(sheet(page)).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`day=${date}`));

    // シートを閉じていれば、カレンダーの日付の上に重なる。
    await press();
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toBeHidden();
    fail();
    await expect(page.getByRole("alert")).toContainText("「用事0」");
    await expect(page.getByRole("alert")).toBeInViewport({ ratio: 1 });
    expect(await wholeLayout(page)).toEqual(before);
    await close.dblclick();
    await expect(close).toBeHidden();
    await expect(sheet(page)).toBeHidden();
    expect(await wholeLayout(page)).toEqual(before);
  });
});

test.describe("家計簿", () => {
  // 同じDBを使うほかのテストの月に出ないように、幅ごとに別の年を使う。
  const years: Record<string, number> = {
    mobile: 2031,
    desktop: 2032,
    webkit: 2033,
  };
  const inYear = (monthAndDay: string) => {
    const year = years[test.info().project.name];
    if (!year) throw new Error("このプロジェクトで使う年がありません");
    return `${year}-${monthAndDay}`;
  };
  const NOW = "2026-12-29T03:00:00Z";
  // fontは、金額の字の大きさの下限。
  const sizes = [
    { width: 320, height: 568, font: 8 },
    { width: 375, height: 667, font: 9 },
    { width: 375, height: 812, font: 9 },
    // Safariのバーが出ているiPhone SE。日付の下の2行を詰める。
    { width: 375, height: 553, font: 9 },
    // 2行入らないので、支出を優先して1行だけ出す。
    { width: 320, height: 460, font: 8, single: true },
    { width: 768, height: 1024, font: 9 },
    { width: 1280, height: 800, font: 14 },
    // 横向きのスマホでは、日付の右に出す。
    { width: 667, height: 375, font: 6.7 },
    { width: 844, height: 390, font: 8.3 },
  ];
  const summary = (page: Page) => page.getByTestId("month-summary");
  const wholeLayout = async (page: Page) => ({
    ...(await layout(page)),
    ...(await headingLayout(page)),
    dates: await page
      .locator("td time")
      .evaluateAll((elements) =>
        elements.map((element) => element.getBoundingClientRect().toJSON()),
      ),
    scroll: await page.evaluate(() => {
      const { scrollWidth, scrollHeight } = document.documentElement;
      return { scrollWidth, scrollHeight };
    }),
  });
  // マスからはみ出すか、日付かほかの金額に重なるもの、出ている数、
  // 字の大きさの種類、隣のマスの金額との一番狭い間。
  const amounts = (page: Page) =>
    page.getByRole("gridcell").evaluateAll((cells) => {
      const problems: string[] = [];
      let count = 0;
      const fonts = new Set<number>();
      let gap = Number.POSITIVE_INFINITY;
      const shown: { row: number; box: DOMRect }[] = [];
      for (const cell of cells) {
        const area = cell.getBoundingClientRect();
        const lines = [
          ...cell.querySelectorAll(
            "[data-testid=calendar-amount] > span, time",
          ),
        ]
          .filter((element) => element.checkVisibility())
          .map((element) => {
            const range = document.createRange();
            range.selectNodeContents(element);
            const box = range.getBoundingClientRect();
            const isDate = element.matches("time");
            const size = Number.parseFloat(getComputedStyle(element).fontSize);
            if (!isDate) {
              count += 1;
              fonts.add(size);
              for (const other of shown) {
                if (other.row !== area.top || other.box.right > box.left) {
                  continue;
                }
                gap = Math.min(gap, box.left - other.box.right);
              }
              shown.push({ row: area.top, box });
            }
            // 行の高さには、字のない上下の空きも入る。
            const middle = (box.top + box.bottom) / 2;
            const half = size * 0.4;
            return {
              text: element.textContent,
              left: box.left,
              right: box.right,
              top: middle - half,
              bottom: middle + half,
            };
          });
        for (const [index, a] of lines.entries()) {
          if (
            a.left < area.left ||
            a.right > area.right ||
            a.top < area.top ||
            a.bottom > area.bottom
          ) {
            problems.push(`はみ出し: ${JSON.stringify([a, area])}`);
          }
          for (const b of lines.slice(index + 1)) {
            if (
              a.left < b.right &&
              b.left < a.right &&
              a.top < b.bottom &&
              b.top < a.bottom
            ) {
              problems.push(`重なり: ${JSON.stringify([a, b])}`);
            }
          }
        }
      }
      return { problems, count, fonts: [...fonts], gap };
    });
  const overflow = (page: Page) =>
    summary(page).evaluate((element) => ({
      x: element.scrollWidth - element.clientWidth,
      y: element.scrollHeight - element.clientHeight,
    }));

  test("大きな金額があっても、どの幅でも重ならず、カレンダーが動かない", async ({
    page,
  }) => {
    test.slow();
    const months = ["02", "05", "08", "11"].map(inYear);
    const path = (month: string) => `/?month=${month}&view=account-book`;
    await openCalendar(page, NOW);
    const measure = async () => {
      const layouts: unknown[] = [];
      for (const month of months) {
        await page.goto(path(month));
        for (const size of sizes) {
          await page.setViewportSize(size);
          await expect(summary(page)).not.toContainText("–");
          layouts.push(await wholeLayout(page));
        }
      }
      return layouts;
    };
    const before = await measure();

    const day = (month: string | undefined, date: number) =>
      `${month}-${String(date).padStart(2, "0")}`;
    const MAX = 99_999_999;
    const both = (date: string, expense: number, income: number) => [
      { date, amount: expense },
      { date, amount: income, kind: "income" as const },
    ];
    const remove = await createTransactions(page, [
      // 3つの合計とも99,999,999円を超え、1日の合計も1億円を超える月。
      ...both(day(months[0], 10), MAX, MAX),
      ...both(day(months[0], 11), MAX, MAX),
      ...both(day(months[0], 11), 23_456_790, MAX),
      ...both(day(months[0], 12), 1, MAX),
      { date: day(months[0], 13), amount: MAX, kind: "income" },
      // 合計の文字数が26文字になる月。
      ...both(day(months[1], 14), 98_000, 98_000),
      ...both(day(months[1], 15), 901_999, 1_001_998),
      // 合計の字を小さくせずに入る、最も長い33文字になる月。
      ...both(day(months[2], 14), 90_000_000, 142_000),
      ...both(day(months[2], 15), 9_999_999, 9_857_999),
      // 省略せずに出す中で、最も幅の広い収入が隣り合う月。
      { date: day(months[3], 14), amount: 888_888, kind: "income" },
      { date: day(months[3], 15), amount: 888_888, kind: "income" },
    ]);
    const expected = [
      ["支出￥223,456,789", "収入￥499,999,995", "収支＋￥276,543,206"],
      ["支出￥999,999", "収入￥1,099,998", "収支＋￥99,999"],
      ["支出￥99,999,999", "収入￥9,999,999", "収支−￥90,000,000"],
      ["支出￥0", "収入￥1,777,776", "収支＋￥1,777,776"],
    ];
    for (const [index, month] of months.entries()) {
      await page.goto(path(month));
      for (const [at, size] of sizes.entries()) {
        await page.setViewportSize(size);
        for (const text of expected[index] ?? []) {
          await expect(summary(page)).toContainText(text);
        }
        await expect(async () => {
          const { problems, count, fonts, gap } = await amounts(page);
          const [single, all] =
            [
              [4, 7],
              [2, 4],
              [2, 4],
              [2, 2],
            ][index] ?? [];
          expect(problems).toEqual([]);
          expect(count).toBe(size.single ? single : all);
          // 桁数や、支出か収入かで、大きさを変えない。
          expect(fonts).toHaveLength(1);
          expect(fonts[0]).toBeGreaterThanOrEqual(size.font);
          expect(gap).toBeGreaterThanOrEqual(1.9);
          expect(await overflow(page)).toEqual({ x: 0, y: 0 });
          expect(await wholeLayout(page)).toEqual(
            before[index * sizes.length + at],
          );
        }).toPass({ timeout: 10_000 });
      }
    }

    // 文字を200%にしても、どちらの行も切れない。
    await page.goto(path(months[0] ?? ""));
    await page.setViewportSize({ width: 375, height: 812 });
    await page.addStyleTag({ content: "html { font-size: 200% }" });
    await expect(async () => {
      expect(await amounts(page)).toMatchObject({ problems: [], count: 7 });
    }).toPass({ timeout: 10_000 });

    // 狭い画面では入らない桁を切り捨て、読み上げでは正確に伝える。
    const cell = page.getByRole("button", { name: /^2月11日/ });
    await page.goto(path(months[0] ?? ""));
    await page.setViewportSize({ width: 320, height: 568 });
    await expect(cell).toContainText("1.2億");
    await expect(cell).toHaveAccessibleName(
      /、支出￥123,456,789、収入￥199,999,998$/,
    );
    await cell.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("支出 ￥123,456,789")).toBeVisible();
    await expect(dialog.getByRole("listitem")).toHaveCount(4);
    await expect(async () => {
      const boxes = await dialog
        .locator("h2, h2 ~ div p, li p:last-child")
        .evaluateAll((elements) =>
          elements.map((element) => {
            const { left, right } = element.getBoundingClientRect();
            return {
              left,
              right,
              hidden: element.scrollWidth > element.clientWidth,
            };
          }),
        );
      expect(boxes.length).toBeGreaterThanOrEqual(7);
      for (const { left, right, hidden } of boxes) {
        expect(left).toBeGreaterThanOrEqual(16);
        expect(right).toBeLessThanOrEqual(304);
        expect(hidden).toBe(false);
      }
      // 日付と合計が重ならない。
      expect(boxes[0]?.right).toBeLessThanOrEqual(boxes[1]?.left ?? 0);
    }).toPass();
    await remove();
  });
});

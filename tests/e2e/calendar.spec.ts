import {
  type CDPSession,
  expect,
  type Locator,
  type Page,
  test,
} from "@playwright/test";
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

  // 作った予定を消す関数を返す。
  async function createEvents(
    page: Page,
    drafts: {
      title: string;
      startDate: string;
      endDate?: string;
      mine?: boolean;
    }[],
  ) {
    const { group } = await (await page.request.get("/api/me")).json();
    const path = `/api/groups/${group.id}/events`;
    const ids: string[] = [];
    for (const { title, startDate, endDate = startDate, mine } of drafts) {
      const response = await page.request.post(path, {
        data: {
          title,
          startDate,
          endDate,
          memberId: mine ? group.myMemberId : null,
          startTime: null,
          endTime: null,
          location: null,
          note: null,
          recurrence: "none",
          recurrenceUntil: null,
        },
      });
      expect(response.status()).toBe(201);
      ids.push((await response.json()).id);
    }
    return async () => {
      for (const id of ids) await page.request.delete(`${path}/${id}`);
    };
  }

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
      const box = await locator.boundingBox();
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
      const shown = { 15: 0, 20: 0 };
      for (const day of [15, 20] as const) {
        const date = page.locator(`time[datetime="${month}-${day}"]`);
        const cell = await boxOf(page.getByRole("cell").filter({ has: date }));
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
          expect(box.left >= number.right || box.top >= number.bottom - 1).toBe(
            true,
          );
        }
      }
      expect(shown).toEqual({ 15: 10, 20: 1 });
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
      const tag = await bars(page)
        .first()
        .evaluate((element) => {
          const { x, y, width, height } = element.getBoundingClientRect();
          return document
            .elementFromPoint(x + width / 2, y + height / 2)
            ?.closest("td")?.tagName;
        });
      expect(tag).toBe("TD");
    }
    await removeEvents();
  });

  test("読み込み中も失敗しても、カレンダーは動かない", async ({ page }) => {
    // 再試行が終わるのを2回待つ。
    test.slow();
    await openCalendar(page, "2026-12-29T03:00:00Z", `/?month=${inYear("08")}`);
    await expect(summary(page)).toContainText("予定0件");
    const todos = summary(page).getByText("未完了のTodo");
    const wholeWithTodos = async () => ({
      ...(await wholeLayout(page)),
      todos: await todos.boundingBox(),
    });
    const first = await wholeWithTodos();

    // 失敗は、再試行がすべて終わってから伝わる。
    let offline = true;
    await page.route("**/api/groups/*/events?*", (route) =>
      offline ? route.abort() : route.continue(),
    );
    await page.reload();
    await expect(summary(page)).toContainText("予定–件");
    expect(await wholeWithTodos()).toEqual(first);
    await expect(page.getByRole("alert")).toHaveText(
      "サーバーにつながりません",
      { timeout: 20_000 },
    );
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
    await expect(page.getByRole("alert")).toHaveText(
      "サーバーにつながりません",
      { timeout: 20_000 },
    );

    offline = false;
    await retry.click();
    await expect(page.getByRole("alert")).toBeHidden();
    await expect(summary(page)).toContainText("予定0件");
    expect(await wholeWithTodos()).toEqual(first);
  });
});

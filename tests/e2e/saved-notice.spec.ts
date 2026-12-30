import { expect, type Locator, type Page, test } from "@playwright/test";
import { ensureGroup, logIn } from "./login";
import { skipRetryWaits } from "./skip-retry-waits";

test.use({ timezoneId: "Asia/Tokyo" });

// 同じDBを使うほかのテストの月に出ないように、幅ごとに別の年を使う。
const year = () => (test.info().project.name === "mobile" ? 2054 : 2055);
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: true });
const card = (page: Page) => page.locator(".animate-notice");
const region = (page: Page) => page.locator("[role=status][aria-live]");

async function box(target: Locator) {
  const found = await target.boundingBox();
  if (!found) throw new Error("表示されていません");
  return { ...found, bottom: found.y + found.height };
}
/** 上から順に、重ならずに並んでいる。 */
async function expectStacked(...targets: Locator[]) {
  const boxes = await Promise.all(targets.map(box));
  for (const [index, { y }] of boxes.entries()) {
    const above = boxes[index - 1];
    if (above) expect(above.bottom).toBeLessThanOrEqual(y);
  }
}
/** 文が枠に収まり、画面の中にある。 */
async function expectFits(page: Page) {
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
  const { x, y, width: cardWidth, bottom } = await box(card(page));
  expect(x).toBeGreaterThanOrEqual(0);
  expect(x + cardWidth).toBeLessThanOrEqual(width);
  expect(y).toBeGreaterThanOrEqual(0);
  expect(bottom).toBeLessThanOrEqual(height);
  expect(
    await card(page).evaluate(
      (element) =>
        element.scrollWidth <= element.clientWidth &&
        element.scrollHeight <= element.clientHeight,
    ),
  ).toBe(true);
}

// 確かめている間に消えないように、知らせの動きを止める。
const hold = (page: Page, css = "") =>
  page.addStyleTag({
    content: `.animate-notice { animation-play-state: paused !important } ${css}`,
  });

async function open(page: Page, path: string) {
  await page.clock.install();
  await page.goto("/");
  await logIn(page);
  await ensureGroup(page);
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

async function pickCategory(page: Page, name: string) {
  await button(page, /^カテゴリ: /).click();
  await page.getByRole("dialog").getByRole("button", { name }).click();
  await expect(button(page, `カテゴリ: ${name}`)).toBeFocused();
}

/** 保存して、作った記録を消す関数を返す。 */
async function save(page: Page, resource: string) {
  const response = page.waitForResponse(
    (each) =>
      each.request().method() === "POST" && each.url().endsWith(resource),
  );
  await button(page, "保存").click();
  const created = await response;
  const { id } = await created.json();
  await expect(button(page, "保存")).toBeHidden();
  return () => page.request.delete(`${created.url()}/${id}`);
}

test("家計簿からほかの月の支出を追加すると、下のメニューの上に日付を知らせ、しばらくすると消える", async ({
  page,
}) => {
  await open(page, `/account-book?month=${year()}-10`);
  const held = await hold(page);
  await page.getByRole("link", { name: "追加", exact: true }).click();
  await page.getByLabel("金額").fill("1200");
  await pickCategory(page, "食費");
  await page.getByLabel("日付").fill(`${year()}-12-05`);
  const remove = await save(page, "/transactions");

  const message = `${year()}年12月5日に保存しました`;
  await expect(card(page)).toHaveText(message);
  await expect(region(page)).toHaveText(message);
  await expectFits(page);
  if (test.info().project.name === "mobile") {
    await expectStacked(card(page), page.getByRole("navigation"));
  }
  await expect(card(page)).toHaveCSS("animation-duration", "2.5s");
  await held.evaluate((style) => (style as Element).remove());
  await expect(card(page)).toBeHidden();
  await expect(region(page)).toBeEmpty();
  await remove();
});

test("1日の詳細に戻ったら、下のボタンの上に知らせ、読み上げの対象にも残る", async ({
  page,
}) => {
  await open(page, `/?month=${year()}-10&day=${year()}-10-14`);
  await hold(page);
  await page.getByRole("link", { name: "＋ この日に追加" }).click();
  await page.getByLabel("予定名").fill("美容院");
  await page.getByLabel("開始日").fill(`${year()}-10-20`);
  const remove = await save(page, "/events");

  const sheet = page.getByRole("dialog");
  await expect(sheet.locator(".animate-notice")).toHaveText(
    `${year()}年10月20日に保存しました`,
  );
  // 読み上げの対象から外れていれば、役割では見つからない。
  await expect(
    page.getByRole("status").filter({ hasText: "10月20日に保存しました" }),
  ).toHaveCount(1);
  await sheet.evaluate((element) =>
    Promise.all(element.getAnimations().map((animation) => animation.finished)),
  );
  await expectStacked(
    card(page),
    sheet.getByRole("link", { name: "＋ この日に追加" }),
  );
  await expectFits(page);
  await remove();
});

test("長い名前は、幅320pxで文字を200%にしても折り返し、ほかの知らせと重ならない", async ({
  page,
}) => {
  const longName = "とても長い名前のはなこさんの表示名は二十字";
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, "/todos");
  // 相手のいるグループは、ほかのテストと取り合うので、応答だけを変える。
  // 画面を移る間に読み直しても失敗しないように、先に読んでおく。
  const me = await (await page.request.get("/api/me")).json();
  const { group } = me;
  group.members = [
    ...group.members.slice(0, 1),
    { id: "partner", displayName: longName, color: "rose" },
  ];
  group.myMemberId = group.members[0].id;
  await page.route("**/api/me", (route) => route.fulfill({ json: me }));
  const sample = {
    dueDate: null,
    memberId: null,
    eventId: null,
    eventTitle: null,
    note: null,
    completedAt: null,
    version: 1,
  };
  const milk = { ...sample, id: "milk", title: "牛乳を買う" };
  let isDone = false;
  await page.route("**/todos/open", (route) =>
    route.fulfill({ json: { todos: isDone ? [] : [milk] } }),
  );
  await page.route("**/todos", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({
          status: 201,
          json: { ...sample, ...route.request().postDataJSON() },
        })
      : route.continue(),
  );
  await page.route("**/completion", (route) => {
    isDone = true;
    return route.fulfill({
      json: { ...milk, completedAt: "2027-01-14T00:00:00Z" },
    });
  });
  await page.goto(`/todos?member=${group.members[0].id}`);
  await hold(page, "html { font-size: 200% }");
  await page.getByRole("link", { name: "追加", exact: true }).click();
  await page.getByLabel("タイトル").fill("電池を買う");
  await page.getByRole("radio", { name: longName }).check({ force: true });
  await button(page, "保存").click();

  await expect(card(page)).toHaveText(`${longName}のTodoとして保存しました`);
  await expectFits(page);
  await page.getByRole("checkbox", { name: "牛乳を買うを完了にする" }).click();
  await expect(button(page, "元に戻す")).toBeVisible();
  await expectStacked(card(page), button(page, "元に戻す"));
  await expectFits(page);
});

test("戻った先を読み込めないことの知らせとも重ならない", async ({ page }) => {
  await open(page, `/account-book?month=${year()}-10`);
  await hold(page);
  await page.getByRole("link", { name: "追加", exact: true }).click();
  await page.getByLabel("金額").fill("1200");
  await pickCategory(page, "食費");
  await page.getByLabel("日付").fill(`${year()}-12-05`);
  await page.route("**/account-book?*", (route) => route.abort());
  const remove = await save(page, "/transactions");

  await expect(card(page)).toBeVisible();
  const retry = button(page, /もう一度試す/);
  await skipRetryWaits(page, retry);
  await expectStacked(card(page), retry);
  await remove();
});

test("設定から追加しても、下のメニューの上に知らせる", async ({ page }) => {
  await open(page, "/settings");
  await hold(page);
  await page.getByRole("link", { name: "追加", exact: true }).click();
  await page.getByLabel("予定名").fill("美容院");
  await page.getByLabel("開始日").fill(`${year()}-10-20`);
  const remove = await save(page, "/events");

  await expect(card(page)).toHaveText(
    `カレンダーの${year()}年10月20日に保存しました`,
  );
  await expectFits(page);
  if (test.info().project.name === "mobile") {
    await expectStacked(card(page), page.getByRole("navigation"));
  }
  await remove();
});

test("知らせが出ている間に1日の詳細を閉じても、ほかの知らせとメニューの上に残る", async ({
  page,
}) => {
  await open(page, `/?month=${year()}-10&day=${year()}-10-14`);
  await hold(page);
  await page.getByRole("link", { name: "＋ この日に追加" }).click();
  await page.getByLabel("予定名").fill("美容院");
  await page.getByLabel("開始日").fill(`${year()}-10-20`);
  await page.route(/\/events\?|\/todos\/due\?/, (route) => route.abort());
  const remove = await save(page, "/events");
  await expect(
    page.getByRole("dialog").locator(".animate-notice"),
  ).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(card(page)).toBeVisible();
  const retry = button(page, /もう一度試す/);
  await skipRetryWaits(page, retry);
  const isMobile = test.info().project.name === "mobile";
  await expectStacked(
    card(page),
    retry,
    ...(isMobile ? [page.getByRole("navigation")] : []),
  );
  await expectFits(page);
  await remove();
});

/** 名前や色を変えずに保存し、移った先の読み直しだけを失敗させる。 */
async function saveAsIs(page: Page, reload: string) {
  await hold(page);
  await page.route(reload, (route) =>
    route.request().method() === "GET" ? route.abort() : route.continue(),
  );
  await button(page, "保存").click();
  await expect(card(page)).toHaveText("保存しました");
}

for (const { name, path, reload } of [
  { name: "設定", path: "/settings/display-name", reload: "**/api/me" },
  {
    name: "メンバーと招待",
    path: "/settings/group-name",
    reload: "**/api/me",
  },
]) {
  test(`${name}に戻って読み直せなくても、保存の知らせは隠れない`, async ({
    page,
  }) => {
    await open(page, path);
    await saveAsIs(page, reload);

    const retry = button(page, /もう一度試す/);
    await skipRetryWaits(page, retry);
    await expectStacked(card(page), retry);
    await expectFits(page);
  });
}

test("カテゴリに戻って読み直せなくても、保存の知らせは隠れない", async ({
  page,
}) => {
  await open(page, "/settings/categories?kind=expense");
  await page.getByRole("link", { name: "食費", exact: true }).click();
  await expect(page.getByLabel("名前")).toHaveValue("食費");
  await saveAsIs(page, "**/categories?*");

  const retry = button(page, /もう一度試す/);
  await skipRetryWaits(page, retry);
  await expectStacked(card(page), retry);
  await expectFits(page);
});

import { expect, type Page, test } from "@playwright/test";
import { createEvents } from "./create-events";
import { createTodos } from "./create-todos";
import { ensureGroup, logIn } from "./login";

test.use({ timezoneId: "Asia/Tokyo" });

// 日本時間の12時。
const NOW = "2027-01-14T03:00:00Z";
// 一覧にはほかのテストのTodoも出るので、名前で見分ける。
const own = (title: string) => `${title}（${test.info().project.name}）`;

const checkbox = (page: Page, title: string) =>
  page.getByRole("checkbox", { name: `${title}を完了にする`, exact: true });
const show = (page: Page, name: string) =>
  page.getByRole("radio", { name, exact: true }).check();
const undo = (page: Page) => page.getByRole("button", { name: "元に戻す" });

// 押してすぐに読み込み直すと、保存する前にやめてしまう。
async function untilSaved(page: Page, press: () => Promise<void>) {
  const saved = page.waitForResponse("**/completion");
  await press();
  expect((await saved).ok()).toBe(true);
}

let cleanUp: (() => Promise<void>) | undefined;

async function openTodos(
  page: Page,
  drafts: Parameters<typeof createTodos>[1],
) {
  await page.clock.setFixedTime(new Date(NOW));
  await page.goto("/");
  await logIn(page);
  await ensureGroup(page);
  cleanUp = await createTodos(page, drafts);
  await page.goto("/todos");
}

// 並行するテストがTodoを足したり消したりすると行の位置が変わるので、渡した分だけを出す。
// 前に押した所へ別の行が来ると、すぐに押したときに、ダブルタップとして無視される。
const showOnly = (page: Page, drafts: { title: string }[]) =>
  page.route("**/todos/open", async (route) => {
    const response = await route.fetch();
    const { todos } = await response.json();
    await route.fulfill({
      response,
      json: {
        todos: todos.filter(({ title }: { title: string }) =>
          drafts.some((draft) => draft.title === title),
        ),
      },
    });
  });

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await cleanUp?.();
  cleanUp = undefined;
});

test("完了にし、元に戻し、もう一度完了にすると、読み込み直しても残る", async ({
  page,
}) => {
  const title = own("書類を提出する");
  await openTodos(page, [{ title, dueDate: "2027-01-07", mine: true }]);
  await expect(
    page
      .getByRole("region", { name: "期限切れ" })
      .getByRole("listitem")
      .filter({ hasText: title }),
  ).toContainText("1月7日・開発用");

  await untilSaved(page, () => checkbox(page, title).click());
  await expect(checkbox(page, title)).toBeHidden();
  await expect(undo(page)).toBeFocused();
  await untilSaved(page, () => undo(page).click());
  await expect(checkbox(page, title)).toBeFocused();
  await page.reload();
  await expect(checkbox(page, title)).not.toBeChecked();

  // キーボードでも押せる。
  await untilSaved(page, () => checkbox(page, title).press("Space"));
  await expect(page.getByText(`「${title}」を完了にしました`)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Todo");
  await show(page, "完了済み");
  await expect(checkbox(page, title)).toBeChecked();
  await expect(page).toHaveURL("/todos?status=completed");

  await checkbox(page, title).click();
  await expect(checkbox(page, title)).toBeHidden();
  await show(page, "未完了");
  await expect(checkbox(page, title)).not.toBeChecked();
});

test("知らせは下のメニューの上に重なり、一覧の位置は動かない", async ({
  page,
}) => {
  const drafts = Array.from({ length: 20 }, (_, index) => ({
    title: own(`項目${String(index).padStart(2, "0")}`),
    dueDate: "2001-01-01",
  }));
  await showOnly(page, drafts);
  await openTodos(page, drafts);
  const [first, second] = drafts.map(({ title }) => checkbox(page, title));
  if (!first || !second) throw new Error("Todoがありません");
  // 上の方までスクロールした位置で確かめる。
  await second.scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 40);
  await expect(second).toBeInViewport();
  const before = await first.boundingBox();

  await second.click();
  await expect(undo(page)).toBeInViewport({ ratio: 1 });

  expect(await first.boundingBox()).toEqual(before);
  const bottom = await undo(page).evaluate(
    (element) => element.getBoundingClientRect().bottom,
  );
  const menu = page.getByRole("navigation", { name: "メニュー" });
  const box = await menu.boundingBox();
  const limit =
    test.info().project.name === "mobile"
      ? (box?.y ?? 0)
      : (page.viewportSize()?.height ?? 0);
  expect(bottom).toBeLessThan(limit);

  // 一番下までスクロールすれば、最後の行も知らせに隠れない。
  await page.keyboard.press("End");
  const last = page.getByRole("checkbox").last();
  await expect
    .poll(async () => {
      const row = await last.boundingBox();
      const notice = await undo(page).boundingBox();
      return row && notice && row.y + row.height <= notice.y;
    })
    .toBe(true);
});

test("長いタイトルは折り返し、幅320pxでも横にはみ出さない", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const kana = "あ".repeat(80) + test.info().project.name;
  const word = "W".repeat(80) + test.info().project.name;
  await openTodos(page, [
    { title: kana, dueDate: "2026-12-30", mine: true },
    { title: word, dueDate: "2027-12-30" },
  ]);
  const width = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );

  for (const title of [kana, word]) {
    await expect(checkbox(page, title)).toBeVisible();
    // 44px以上の範囲で押せる。
    const box = await checkbox(page, title).boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
    const row = page.getByRole("listitem").filter({ hasText: title });
    expect((await row.boundingBox())?.height).toBeGreaterThan(80);
  }
  expect(await width()).toBeLessThanOrEqual(0);

  await checkbox(page, word).click();
  await expect(undo(page)).toBeInViewport({ ratio: 1 });
  await expect(page.getByText("を完了にしました")).toBeInViewport({ ratio: 1 });
  expect(await width()).toBeLessThanOrEqual(0);
});

test("ダブルクリックでは1件だけを完了にし、知らせが重なっても最後の行が見える", async ({
  page,
}) => {
  const drafts = Array.from({ length: 20 }, (_, index) => ({
    title: own(`用事${String(index).padStart(2, "0")}`),
  }));
  await showOnly(page, drafts);
  await openTodos(page, drafts);
  const [first, second, third] = drafts.map(({ title }) => title);
  if (!first || !second || !third) throw new Error("Todoがありません");

  await untilSaved(page, () => checkbox(page, first).dblclick());
  await expect(page.getByText(`「${first}」を完了にしました`)).toBeVisible();
  await expect(checkbox(page, second)).not.toBeChecked();

  // 保存できなかった理由と、読み込めなかった知らせも重ねる。
  await page.route("**/completion", (route) => route.abort());
  await undo(page).click();
  await expect(page.getByRole("alert")).toContainText(first);
  await expect(undo(page)).toBeFocused();
  // 戻した行がまた消えて、下の行が動いてから押す。
  await expect(checkbox(page, first)).toBeHidden();
  await checkbox(page, third).click();
  await expect(page.getByRole("alert")).toContainText("2件のTodo");
  await page.unroute("**/completion");
  await checkbox(page, second).click();
  await expect(undo(page)).toBeFocused();
  await expect(page.getByRole("alert")).toContainText("2件のTodo");

  await expect
    .poll(async () => {
      // 知らせの高さに合わせて、一覧の下の余白が後から広がる。
      await page.keyboard.press("End");
      const row = await page.getByRole("checkbox").last().boundingBox();
      const notice = await page.getByRole("alert").locator("..").boundingBox();
      return row && notice && row.y + row.height <= notice.y;
    })
    .toBe(true);
});

// ほかのテストの月に出ないように、幅ごとに別の年を使う。
const years: Record<string, number> = { mobile: 2063, desktop: 2064 };
const inYear = (monthAndDay: string) => {
  const year = years[test.info().project.name];
  if (!year) throw new Error("このプロジェクトで使う年がありません");
  return `${year}-${monthAndDay}`;
};
const field = (page: Page, name: string) =>
  page.getByLabel(name, { exact: true });
const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();
const heading = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true });
const DUE = "締切日（なしでもよい）";

test("タイトルだけで作り、一覧から編集し、削除する", async ({ page }) => {
  const title = own("電球を買う");
  await openTodos(page, []);
  await page.getByRole("link", { name: "追加", exact: true }).click();
  await expect(heading(page, "追加")).toBeFocused();
  await expect(field(page, DUE)).toHaveValue("");
  await field(page, "タイトル").fill(title);
  // 続けて押しても、1件だけ作る。
  await page.getByRole("button", { name: "保存" }).dblclick();

  await expect(heading(page, "Todo")).toBeVisible();
  await expect(checkbox(page, title)).toHaveCount(1);

  await page.getByRole("link", { name: title }).click();
  await expect(field(page, "タイトル")).toHaveValue(title);
  await expect(heading(page, "Todoを編集")).toBeFocused();
  await field(page, DUE).fill("2027-01-07");
  await field(page, "タイトル").press("Enter");
  await expect(
    page
      .getByRole("region", { name: "期限切れ" })
      .getByRole("listitem")
      .filter({ hasText: title }),
  ).toContainText("1月7日・全員");

  await page.getByRole("link", { name: title }).click();
  // 日付と消すボタンは、スマホの幅でも名前と同じ行に収まる。
  const centers = [
    page.getByText(DUE),
    field(page, DUE),
    page.getByRole("button", { name: "締切日を消す" }),
  ].map(async (part) => {
    const box = await part.boundingBox();
    return box && Math.round(box.y + box.height / 2);
  });
  expect(new Set(await Promise.all(centers)).size).toBe(1);
  await press(page, "締切日を消す");
  await expect(field(page, DUE)).toBeFocused();
  await press(page, "保存");
  await expect(
    page
      .getByRole("region", { name: "締切なし" })
      .getByRole("listitem")
      .filter({ hasText: title }),
  ).toBeVisible();

  await page.getByRole("link", { name: title }).click();
  await press(page, "Todoを削除");
  await press(page, "削除する");
  await expect(heading(page, "Todo")).toBeVisible();
  await expect(checkbox(page, title)).toHaveCount(0);
});

test("予定から追加して紐づけ、予定を消すと、Todoが残って紐づけが外れる", async ({
  page,
}) => {
  const [event, title] = [own("温泉旅行"), own("手土産を買う")];
  const date = inYear("03-22");
  await openTodos(page, []);
  const removeEvents = await createEvents(page, [
    { title: event, startDate: date },
  ]);
  await page.goto(`/?day=${date}`);
  await page.getByRole("dialog").getByRole("link", { name: event }).click();
  await page.getByRole("link", { name: "この予定のTodoを追加" }).click();
  await expect(field(page, DUE)).toHaveValue(date);
  await field(page, "タイトル").fill(title);

  // 予定に切り替えて戻しても、タイトルと紐づけが残る。
  await page.getByRole("radio", { name: "予定", exact: true }).check();
  await expect(field(page, "予定名")).toHaveValue(title);
  await expect(page.getByRole("radio", { name: "予定" })).toBeFocused();
  await page.getByRole("radio", { name: "Todo", exact: true }).check();
  await expect(field(page, "タイトル")).toHaveValue(title);
  await press(page, "保存");

  await expect(heading(page, "予定")).toBeVisible();
  const linked = page.getByRole("region", { name: "紐づくTodo" });
  await expect(linked.getByRole("listitem")).toHaveText([new RegExp(title)]);
  await checkbox(page, title).click();
  await expect(checkbox(page, title)).toBeChecked();
  await expect(checkbox(page, title)).toBeFocused();
  await checkbox(page, title).click();

  // 紐づける予定を選び直す。
  await linked.getByRole("link", { name: title }).click();
  await press(page, `紐づく予定: ${event}`);
  const picker = page.getByRole("dialog", { name: "紐づく予定" });
  await picker.getByRole("button", { name: "次の月" }).click();
  await expect(picker.getByText("この月の予定はありません")).toBeVisible();
  await picker.getByRole("button", { name: "前の月" }).click();
  await picker.getByRole("button", { name: event }).click();
  await expect(
    page.getByRole("button", { name: `紐づく予定: ${event}` }),
  ).toBeFocused();
  await press(page, "キャンセル");

  await press(page, "予定を削除");
  await expect(page.getByRole("alertdialog")).toContainText(
    "紐づくTodo1件は残り、紐づけだけが外れます。",
  );
  await press(page, "削除する");
  // 予定の行はなくなり、Todoは紐づけだけが外れて残る。
  await expect(page.getByRole("dialog").getByRole("listitem")).toHaveText(
    `${title}全員`,
  );
  await page.goto("/todos");
  await page.getByRole("link", { name: title }).click();
  await expect(
    page.getByRole("button", { name: "紐づく予定: なし" }),
  ).toBeVisible();
  await press(page, "Todoを削除");
  await press(page, "削除する");
  await expect(heading(page, "Todo")).toBeVisible();
  await removeEvents();
});

test("ほかのブラウザで先に変更されたら上書きせず、完了なら消さずに保存する", async ({
  page,
  browser,
}) => {
  const title = own("宿を予約する");
  await openTodos(page, [{ title }]);
  const context = await browser.newContext({ timezoneId: "Asia/Tokyo" });
  const other = await context.newPage();
  await other.clock.setFixedTime(new Date(NOW));
  await other.goto("/");
  await logIn(other);
  await other.goto("/todos");
  await page.getByRole("link", { name: title }).click();
  await field(page, "タイトル").fill(`${title}1`);

  await other.getByRole("link", { name: title }).click();
  await field(other, "メモ").fill("駅の近く");
  await press(other, "保存");
  await expect(heading(other, "Todo")).toBeVisible();
  await press(page, "保存");
  await press(page, "最新を読み込む");
  await expect(field(page, "メモ")).toHaveValue("駅の近く");

  await field(page, "タイトル").fill(`${title}2`);
  const completed = other.waitForResponse("**/completion");
  await checkbox(other, title).click();
  await completed;
  await press(page, "保存");
  await expect(heading(page, "Todo")).toBeVisible();
  await show(page, "完了済み");
  await expect(checkbox(page, `${title}2`)).toBeChecked();
  await context.close();
});

test("幅320pxでも、追加と選ぶ画面がはみ出さない", async ({ page }) => {
  await openTodos(page, []);
  const removeEvents = await createEvents(page, [
    { title: "W".repeat(100), startDate: inYear("05-10") },
  ]);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(`/todos/new?day=${inYear("05-10")}`);
  await field(page, "タイトル").fill("W".repeat(101));
  await field(page, "メモ").fill("W".repeat(2001));
  await press(page, "紐づく予定: なし");
  const picker = page.getByRole("dialog", { name: "紐づく予定" });
  await picker.getByRole("button", { name: /^W/ }).click();
  await press(page, "保存");
  await expect(field(page, "タイトル")).toBeFocused();

  const { width, boxes } = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    boxes: [
      ...document.querySelectorAll(
        "form label:not(fieldset *), form span.shrink-0, form input:not([type=radio]), form button, form textarea",
      ),
    ].map((element) => {
      const { left, right, top, bottom } = element.getBoundingClientRect();
      return { name: element.textContent, left, right, top, bottom };
    }),
  }));
  expect(width).toBe(320);
  expect(boxes.length).toBeGreaterThan(7);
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
  // 日付が欠けずに見える幅がある。
  const date = await field(page, DUE).boundingBox();
  expect(date?.width).toBeGreaterThanOrEqual(112);
  await removeEvents();
});

test("予定の画面でダブルクリックしても、1件だけを完了にする", async ({
  page,
}) => {
  const [event, first, second] = [own("花見"), own("敷物"), own("飲み物")];
  const date = inYear("04-02");
  await openTodos(page, []);
  const removeEvents = await createEvents(page, [
    { title: event, startDate: date },
  ]);
  await page.goto(`/?day=${date}`);
  await page.getByRole("dialog").getByRole("link", { name: event }).click();
  for (const title of [first, second]) {
    await page.getByRole("link", { name: "この予定のTodoを追加" }).click();
    await field(page, "タイトル").fill(title);
    await press(page, "保存");
    await expect(checkbox(page, title)).toBeVisible();
  }

  await untilSaved(page, () => checkbox(page, first).dblclick());
  await expect(checkbox(page, first)).toBeChecked();
  await expect(checkbox(page, second)).not.toBeChecked();
  await page.reload();
  await expect(checkbox(page, first)).toBeChecked();
  await expect(checkbox(page, second)).not.toBeChecked();
  await removeEvents();
  for (const title of [first, second]) {
    await page.goto("/todos");
    if (title === first) await show(page, "完了済み");
    await page.getByRole("link", { name: title }).click();
    await press(page, "Todoを削除");
    await press(page, "削除する");
    await expect(heading(page, "Todo")).toBeVisible();
  }
});

test("予定を選ぶ画面は「戻る」で閉じ、月を移るボタンは同じ場所に残る", async ({
  page,
}) => {
  await openTodos(page, []);
  const removeEvents = await createEvents(
    page,
    Array.from({ length: 15 }, (_, index) => ({
      title: own(`練習${index}`),
      startDate: inYear("08-10"),
    })),
  );
  await page.getByRole("link", { name: "追加", exact: true }).click();
  await field(page, "タイトル").fill("消えない");
  await field(page, DUE).fill(inYear("08-10"));
  await press(page, "紐づく予定: なし");
  const picker = page.getByRole("dialog", { name: "紐づく予定" });
  await picker.getByRole("button", { name: own("練習14") }).click();
  await press(page, `紐づく予定: ${own("練習14")}`);
  await expect(picker.getByText(`選択中: ${own("練習14")}`)).toBeInViewport();
  // 開くときの動きが終わるのを待つ。
  await picker.evaluate((element) =>
    Promise.all(element.getAnimations().map(({ finished }) => finished)),
  );
  const next = picker.getByRole("button", { name: "次の月" });
  const place = await next.boundingBox();

  await picker.getByRole("button", { name: own("練習9") }).hover();
  await page.mouse.wheel(0, 300);
  await expect(
    picker.getByRole("button", { name: "なし" }),
  ).not.toBeInViewport();
  expect(await next.boundingBox()).toEqual(place);
  await next.click();
  await expect(picker.getByText("この月の予定はありません")).toBeVisible();
  expect(await next.boundingBox()).toEqual(place);

  await page.goBack();
  await expect(picker).toBeHidden();
  await expect(field(page, "タイトル")).toHaveValue("消えない");
  await press(page, "キャンセル");
  await expect(heading(page, "Todo")).toBeVisible();
  await removeEvents();
});

test("知らせのボタンをダブルクリックしても、下にある行の編集を開かない", async ({
  page,
}) => {
  const drafts = Array.from({ length: 20 }, (_, index) => ({
    title: own(`掃除${String(index).padStart(2, "0")}`),
  }));
  await openTodos(page, drafts);
  const title = drafts[0]?.title ?? "";
  for (const name of ["元に戻す", "知らせを閉じる"]) {
    const button = page.getByRole("button", { name });
    await untilSaved(page, () => checkbox(page, title).click());
    await expect(button).toBeVisible();
    // 下にあるのが行だと確かめておく。
    const at = await button.boundingBox();
    if (!at) throw new Error("ボタンがありません");
    const isOverRow = await page.evaluate(
      ([x, y]) =>
        document
          .elementsFromPoint(x, y)
          .some((element) => element.matches("li a")),
      [at.x + at.width / 2, at.y + at.height / 2] as const,
    );
    expect(isOverRow).toBe(true);

    await button.dblclick();
    await expect(button).toBeHidden();
    await expect(page).toHaveURL("/todos");
    await expect(heading(page, "Todo")).toBeVisible();
  }
});

test("保存を待つ間に「進む」で選ぶ画面を開いても、済んだら一覧に戻る", async ({
  page,
}) => {
  await openTodos(page, []);
  const title = own("待つ間に進む");
  await page.route("**/api/groups/*/todos/**", async (route) => {
    if (route.request().method() !== "GET") {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    await route.continue();
  });
  await page.route("**/api/groups/*/todos", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.continue();
  });
  const picker = page.getByRole("dialog", { name: "紐づく予定" });
  const saveAndGoForward = async (...names: string[]) => {
    await press(page, "紐づく予定: なし");
    await expect(picker).toBeVisible();
    await page.goBack();
    await expect(picker).toBeHidden();
    for (const name of names) await press(page, name);
    await page.goForward();
    await expect(picker).toBeVisible();
    await expect(heading(page, "Todo")).toBeVisible();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(page.getByRole("alertdialog")).toBeHidden();
  };

  await page.getByRole("link", { name: "追加", exact: true }).click();
  await field(page, "タイトル").fill(title);
  await saveAndGoForward("保存");
  await page.getByRole("link", { name: title }).click();
  await saveAndGoForward("保存");
  // URLを直接開いたとき。
  await page.goto(
    (await page.getByRole("link", { name: title }).getAttribute("href")) ?? "",
  );
  await saveAndGoForward("Todoを削除", "削除する");
  await expect(page.getByRole("link", { name: title })).toBeHidden();
});

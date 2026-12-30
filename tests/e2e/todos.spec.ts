import { expect, type Page, test } from "@playwright/test";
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

  await checkbox(page, title).click();
  await expect(checkbox(page, title)).toBeHidden();
  await expect(undo(page)).toBeFocused();
  await undo(page).click();
  await expect(checkbox(page, title)).toBeFocused();
  await page.reload();
  await expect(checkbox(page, title)).not.toBeChecked();

  // キーボードでも押せる。
  await checkbox(page, title).press("Space");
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
  // 並行するテストがTodoを足すと位置が変わるので、自分の分だけを出す。
  await page.route("**/todos/open", async (route) => {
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
  await openTodos(page, drafts);
  const [first, second, third] = drafts.map(({ title }) => title);
  if (!first || !second || !third) throw new Error("Todoがありません");

  await checkbox(page, first).dblclick();
  await expect(page.getByText(`「${first}」を完了にしました`)).toBeVisible();
  await expect(checkbox(page, second)).not.toBeChecked();

  // 保存できなかった理由と、読み込めなかった知らせも重ねる。
  await page.route("**/completion", (route) => route.abort());
  await undo(page).click();
  await expect(page.getByRole("alert")).toContainText(first);
  await expect(undo(page)).toBeFocused();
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

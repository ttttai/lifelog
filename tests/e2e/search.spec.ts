import { expect, type Page, test } from "@playwright/test";
import { createEvents } from "./create-events";
import { createTodos } from "./create-todos";
import { createTransactions } from "./create-transactions";
import { openCalendar } from "./open-calendar";

test.use({ timezoneId: "Asia/Tokyo" });

const NOW = "2027-01-14T03:00:00Z";
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const box = (page: Page) => page.getByRole("searchbox", { name: "探す言葉" });

test("言葉で探して詳細を開き、戻ると同じ位置に結果が残る", async ({ page }, {
  project,
}) => {
  await openCalendar(page, NOW);
  // 幅ごとのテストが同じDBを並行して使うので、ほかと重ならない言葉にする。
  const word = `検索${project.name}`;
  const remove = [
    await createEvents(page, [
      { title: `${word}の予定`, startDate: "2027-02-05", mine: true },
      ...Array.from({ length: 20 }, (_, index) => ({
        title: `${word}の昔の予定${index + 1}`,
        startDate: `2026-03-${String(index + 1).padStart(2, "0")}`,
      })),
    ]),
    await createTodos(page, [{ title: `${word}のTodo` }]),
    await createTransactions(page, [
      { note: `${word}の支出`, date: "2027-01-06", amount: 3900 },
    ]),
  ];

  await page.getByRole("link", { name: "検索" }).click();
  await expect(box(page)).toBeFocused();
  await expect(page.getByRole("navigation")).toBeVisible({
    visible: project.name === "desktop",
  });
  await box(page).fill(word);
  await expect(page.getByRole("radio", { name: "すべて 23" })).toBeChecked();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([
    "これから",
    "締切なし",
    "これまで",
    "2026年",
  ]);

  const last = page.getByText(`${word}の昔の予定1`, { exact: true });
  await last.scrollIntoViewIfNeeded();
  const position = await page.evaluate(() => scrollY);
  expect(position).toBeGreaterThan(0);
  await last.click();
  await expect(
    page.getByRole("heading", { name: `${word}の昔の予定1` }),
  ).toBeVisible();
  await page.goBack();
  await expect(last).toBeInViewport();
  expect(await page.evaluate(() => scrollY)).toBe(position);
  await expect(box(page)).toHaveValue(word);

  for (const each of remove) await each();
});

test("幅が狭くても、文字を200%にしても、横にはみ出さない", async ({ page }) => {
  await openCalendar(page, NOW);
  const remove = await createTransactions(page, [
    {
      note: "とても長い名前の買い物".repeat(3),
      date: "2026-12-28",
      amount: 9_999_999,
    },
  ]);
  for (const width of [320, 375]) {
    await page.setViewportSize({ width, height: 568 });
    for (const path of [
      "/?month=2027-12",
      "/account-book?month=2027-12",
      "/todos",
      "/search",
      "/search?q=とても長い名前",
      "/search?q=見つからない長い長い長い長い言葉",
    ]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeAttached();
      if (path.includes("q=")) {
        await expect(page.getByText(/見つかり/)).toBeVisible();
      }
      expect(await overflow(page), `${path} ${width}px`).toBe(0);
      await page.addStyleTag({ content: "html { font-size: 200% }" });
      expect(await overflow(page), `${path} ${width}px`).toBe(0);
    }
  }
  await remove();
});

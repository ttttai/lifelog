import { expect, type Page, test } from "@playwright/test";
import { clearGroups } from "./clear-groups";
import { homeHeading } from "./home";
import { logIn } from "./login";

// グループを作り直すので、ほかのテストがすべて終わってから動かす。
const SELF = "あ".repeat(20);
const PARTNER = "W".repeat(20);
const RENAMED = "はなこ";

async function makeGroupOfTwo(page: Page, partner: Page) {
  clearGroups();
  await page.goto("/");
  await logIn(page, "user1@example.com");
  const created = await page.request.post("/api/groups", {
    data: { name: "ふたりの家", displayName: SELF },
  });
  expect(created.status()).toBe(201);
  const { id } = await created.json();
  const invited = await page.request.post(`/api/groups/${id}/invitations`, {
    data: {},
  });
  const { token } = await invited.json();

  await partner.goto("/");
  await logIn(partner, "user2@example.com");
  const accepted = await partner.request.post("/api/invitations/accept", {
    data: { token, displayName: PARTNER },
  });
  expect(accepted.status()).toBe(200);
}

// 表、全マス、集計欄の位置と大きさ。
async function layout(page: Page) {
  const boxes = (elements: Element[]) =>
    elements.map((element) => element.getBoundingClientRect().toJSON());
  return {
    table: await page.getByRole("table").evaluateAll(boxes),
    cells: await page.getByRole("cell").evaluateAll(boxes),
    summary: await page.getByTestId("month-summary").evaluateAll(boxes),
    switches: await page.getByRole("group").evaluateAll(boxes),
  };
}

// 中身が1行に収まらないと、横か縦にはみ出す。
const overflow = (page: Page) =>
  page.getByTestId("month-summary").evaluate((element) => ({
    x: element.scrollWidth - element.clientWidth,
    y: element.scrollHeight - element.clientHeight,
    page: document.documentElement.scrollWidth - window.innerWidth,
  }));

test("切り替えても、カレンダーの位置とマスの大きさが変わらない", async ({
  browser,
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-29T03:00:00Z"));
  const partner = await (await browser.newContext()).newPage();
  await makeGroupOfTwo(page, partner);

  const member = page.getByRole("group", { name: "表示するメンバー" });
  const view = page.getByRole("group", { name: "表示する内容" });
  for (const size of [
    { width: 375, height: 812 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(size);
    await page.goto("/");
    await expect(homeHeading(page)).toHaveText("2026年12月");
    await expect(member.getByRole("radio")).toHaveCount(3);
    const first = await layout(page);
    expect(first.cells).toHaveLength(42);
    // 選択肢は、切り替えの高さいっぱいに広がる。
    for (const group of [member, view]) {
      const height = (await group.boundingBox())?.height;
      for (const radio of await group.getByRole("radio").all()) {
        expect((await radio.boundingBox())?.height).toBe(height);
      }
    }

    // 2026年12月は5週、2027年1月は6週にまたがる月。
    for (const month of ["2026-12", "2027-01"]) {
      await page.goto(`/?month=${month}`);
      await expect(homeHeading(page)).toBeVisible();
      for (const content of ["予定", "家計簿"]) {
        await view.getByRole("radio", { name: content }).check();
        for (const name of ["全体", SELF, PARTNER]) {
          await member.getByRole("radio", { name }).check();
          await expect(member.getByRole("radio", { name })).toBeChecked();
          expect(await layout(page)).toEqual(first);
          expect(await overflow(page)).toEqual({ x: 0, y: 0, page: 0 });
        }
      }
    }

    // 金額はまだ0なので、大きな金額は表示を書き換えて確かめる。
    // 1つ目は13pxのまま入る最も長い組、2つ目は文字を小さくする組。
    for (const [amounts, compact] of [
      [["￥9,999,999", "￥999,999", "−￥99,999"], false],
      [["￥9,999,999", "￥9,999,999", "−￥9,999,999"], true],
    ] as const) {
      const rewritten = await page.getByTestId("month-summary").evaluate(
        (summary, { amounts, compact }) => {
          const spans = summary.querySelectorAll("p > span:last-child");
          spans.forEach((span, i) => {
            span.textContent = amounts[i] ?? "";
            // 画面が長い金額に付けるものと同じ指定。
            span.classList.toggle("max-md:text-[11px]", compact);
          });
          return spans.length;
        },
        { amounts, compact },
      );
      expect(rewritten).toBe(3);
      expect(await layout(page)).toEqual(first);
      expect(await overflow(page)).toEqual({ x: 0, y: 0, page: 0 });
    }
  }

  // 長い名前は省略し、短い名前に変えても大きさは変えない。
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await expect(homeHeading(page)).toBeVisible();
  const long = await layout(page);
  expect(long.cells).toHaveLength(42);
  expect(
    await member
      .getByText(PARTNER)
      .evaluate((element) => element.scrollWidth > element.clientWidth),
  ).toBe(true);
  const { group } = await (await partner.request.get("/api/me")).json();
  const renamed = await partner.request.patch(
    `/api/groups/${group.id}/members/me`,
    { data: { displayName: RENAMED } },
  );
  expect(renamed.status()).toBe(200);
  await page.reload();
  await expect(member.getByRole("radio", { name: RENAMED })).toBeVisible();
  await expect(member.getByRole("radio", { name: PARTNER })).toBeHidden();
  expect(await layout(page)).toEqual(long);
});

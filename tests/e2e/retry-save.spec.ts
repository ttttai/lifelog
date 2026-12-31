import { expect, type Page, test } from "@playwright/test";
import { chooseCategory } from "./choose-category";
import { ensureGroup, logIn } from "./login";

test.use({ timezoneId: "Asia/Tokyo" });

// 同じDBを使うほかのテストの月に出ないように、幅ごとに別の月を使う。
const month = () =>
  test.info().project.name.startsWith("mobile") ? "2097-10" : "2097-11";
const field = (page: Page, name: string) =>
  page.getByLabel(name, { exact: true });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function pickCategory(page: Page, name: string) {
  await page.getByRole("button", { name: /^カテゴリ: / }).click();
  await page.getByRole("dialog").getByRole("button", { name }).click();
  await expect(button(page, `カテゴリ: ${name}`)).toBeFocused();
}

type Item = { id: string; title?: string; name?: string; note?: string };

const KINDS: {
  kind: string;
  resource: string;
  open: () => string;
  /** nameは、ほかの記録と見分けるための名前。 */
  fill: (page: Page, name: string) => Promise<void>;
  /** 名前を入れた欄。直してから保存し直す。 */
  named: string;
  list: () => string;
}[] = [
  {
    kind: "予定",
    resource: "events",
    open: () => `/events/new?day=${month()}-05`,
    fill: (page, name) => field(page, "予定名").fill(name),
    named: "予定名",
    list: () => `events?from=${month()}-01&to=${month()}-30`,
  },
  {
    kind: "Todo",
    resource: "todos",
    open: () => `/todos/new?day=${month()}-05`,
    fill: (page, name) => field(page, "タイトル").fill(name),
    named: "タイトル",
    list: () => `todos/due?from=${month()}-01&to=${month()}-30`,
  },
  {
    kind: "支出",
    resource: "transactions",
    open: () => `/transactions/new?kind=expense&day=${month()}-05`,
    fill: async (page, name) => {
      await field(page, "金額").fill("1200");
      await chooseCategory(page, "食費");
      await field(page, "メモ").fill(name);
    },
    named: "メモ",
    list: () => `account-book?from=${month()}-01&to=${month()}-30`,
  },
  {
    kind: "固定費",
    resource: "fixed-costs",
    open: () => `/fixed-costs/new?month=${month()}`,
    fill: async (page, name) => {
      await field(page, "名前").fill(name);
      await field(page, "金額").fill("1200");
      await pickCategory(page, "食費");
    },
    named: "名前",
    list: () => "fixed-costs",
  },
];

for (const { kind, resource, open, fill, named, list } of KINDS) {
  test(`保存の応答が届かず、直してもう一度保存しても、1件だけになる: ${kind}`, async ({
    page,
  }) => {
    await page.goto("/");
    await logIn(page);
    await ensureGroup(page);
    const { group } = await (await page.request.get("/api/me")).json();
    const base = `/api/groups/${group.id}`;
    const name = `やり直し ${crypto.randomUUID()}`;
    const found = async () => {
      const body = await (await page.request.get(`${base}/${list()}`)).json();
      const items = Object.values(body)[0] as Item[];
      return items
        .map((item) => item.title ?? item.name ?? item.note ?? "")
        .filter((each) => each.startsWith(name));
    };

    const answers: { id: string; status: number }[] = [];
    // リクエストはAPIに届け、1回目の応答だけを捨てる。
    await page.route(`**${base}/${resource}`, async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      const response = await route.fetch();
      const { id } = await response.json();
      answers.push({ id, status: response.status() });
      if (answers.length === 1) await route.abort();
      else await route.fulfill({ response });
    });
    await page.goto(open());
    await fill(page, name);
    await button(page, "保存").click();
    await expect(page.getByRole("alert")).toHaveText(
      "保存できませんでした。もう一度お試しください",
    );
    expect(await found()).toEqual([name]);

    await field(page, named).fill(`${name} 直した`);
    await button(page, "保存").click();
    await expect(button(page, "保存")).toBeHidden();

    expect(await found()).toEqual([`${name} 直した`]);
    const [first, second] = answers;
    expect(answers).toHaveLength(2);
    expect(first?.status).toBe(201);
    expect(second).toEqual({ id: first?.id, status: 200 });
    await page.request.delete(`${base}/${resource}/${first?.id}`);
  });
}

for (const { how, comeBack } of [
  {
    how: "「戻る」「進む」で開き直して",
    comeBack: async (page: Page) => {
      await page.goBack();
      await expect(button(page, "保存")).toBeHidden();
      await page.goForward();
    },
  },
  {
    how: "ログインが切れて、同じ人がログインして",
    comeBack: async (page: Page) => {
      await page.context().clearCookies();
      await button(page, "保存").click();
      await logIn(page);
    },
  },
]) {
  test(`種類を切り替えて保存した応答が届かず、${how}もう一度保存しても、1件だけになる`, async ({
    page,
  }) => {
    await page.goto("/");
    await logIn(page);
    await ensureGroup(page);
    const { group } = await (await page.request.get("/api/me")).json();
    const todos = `/api/groups/${group.id}/todos`;
    const name = `切り替え ${crypto.randomUUID()}`;
    const found = async () => {
      const body = await (await page.request.get(`${todos}/open`)).json();
      return (body.todos as { id: string; title: string }[]).filter(
        ({ title }) => title === name,
      );
    };
    let lost = false;
    await page.route(`**${todos}`, async (route) => {
      if (lost || route.request().method() !== "POST") return route.continue();
      lost = true;
      await route.fetch();
      await route.abort();
    });
    await page.getByRole("link", { name: "追加" }).click();
    await field(page, "予定名").fill(name);
    await page.getByRole("radio", { name: "Todo" }).check();
    await expect(field(page, "タイトル")).toHaveValue(name);
    await button(page, "保存").click();
    await expect(page.getByRole("alert")).toBeVisible();
    expect(await found()).toHaveLength(1);

    await comeBack(page);
    await expect(field(page, "タイトル")).toHaveValue(name);
    await button(page, "保存").click();
    await expect(button(page, "保存")).toBeHidden();

    const saved = await found();
    expect(saved).toHaveLength(1);
    // 保存した後は、「進む」で開いても、新しい記録になる。
    await page.goForward();
    await expect(field(page, "タイトル")).toHaveValue("");
    await page.request.delete(`${todos}/${saved[0]?.id}`);
  });
}

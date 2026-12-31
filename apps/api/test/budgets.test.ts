import { env } from "cloudflare:workers";
import type {
  Budget,
  BudgetDraft,
  BudgetsResponse,
  Category,
  Group,
} from "@lifelog/contract";
import { beforeEach, expect, test } from "vitest";
import { send } from "./send";

const USER1 = "lifelog_local_user=user1%40example.com";
const USER2 = "lifelog_local_user=user2%40example.com";

let group: Group;
let food: Category;
let dining: Category;

const createGroup = async (cookie: string) =>
  (
    await send("/api/groups", {
      method: "POST",
      cookie,
      body: { name: "家", displayName: "たろう" },
    })
  ).json<Group>();
const createCategory = async (
  name: string,
  { kind = "expense", cookie = USER1, groupId = group.id } = {},
) => {
  const res = await send(`/api/groups/${groupId}/categories`, {
    method: "POST",
    cookie,
    body: { kind, name, color: "orange" },
  });
  expect(res.status).toBe(201);
  return res.json<Category>();
};
const save = (month: string, draft: object, cookie = USER1) =>
  send(`/api/groups/${group.id}/budgets/${month}`, {
    method: "PUT",
    cookie,
    body: draft,
  });
const saved = async (month: string, draft: BudgetDraft) => {
  const res = await save(month, draft);
  expect(res.status).toBe(200);
  return res.json<Budget>();
};
const list = async () => {
  const res = await send(`/api/groups/${group.id}/budgets`, { cookie: USER1 });
  expect(res.status).toBe(200);
  return (await res.json<BudgetsResponse>()).budgets;
};
/** 月ごとの、バッファとカテゴリごとの金額。 */
const amounts = async () =>
  (await list()).map(({ month, buffer, items }) => [
    month,
    buffer,
    ...items.map(({ category, amount }) => `${category.name} ${amount}`),
  ]);
const draft = (amount: number, buffer = 0): BudgetDraft => ({
  buffer,
  items: [{ categoryId: food.id, amount }],
});

beforeEach(async () => {
  for (const table of [
    "budgets",
    "categories",
    "memberships",
    "groups",
    "users",
  ]) {
    await env.DB.prepare(`DELETE FROM ${table}`).run();
  }
  group = await createGroup(USER1);
  food = await createCategory("おやつ");
  dining = await createCategory("カフェ");
});

test("決めるまでは空。決めると、カテゴリの並び順で返す", async () => {
  expect(await list()).toEqual([]);

  const budget = await saved("2027-01", {
    buffer: 30_000,
    items: [
      { categoryId: dining.id, amount: 20_000 },
      { categoryId: food.id, amount: 50_000 },
    ],
  });
  expect(budget).toEqual({
    month: "2027-01",
    buffer: 30_000,
    items: [
      {
        category: { id: food.id, name: "おやつ", color: "orange" },
        amount: 50_000,
      },
      {
        category: { id: dining.id, name: "カフェ", color: "orange" },
        amount: 20_000,
      },
    ],
  });
  expect(await list()).toEqual([budget]);
});

test("後の月で変えても、前の月の予算は残る", async () => {
  await saved("2027-01", draft(50_000, 1000));
  await saved("2027-03", {
    buffer: 0,
    items: [{ categoryId: dining.id, amount: 7000 }],
  });
  expect(await amounts()).toEqual([
    ["2027-01", 1000, "おやつ 50000"],
    ["2027-03", 0, "カフェ 7000"],
  ]);
});

test("前の月から変えると、同じ月の内容を置き換え、後の月の予算を消す", async () => {
  await saved("2026-12", draft(100));
  await saved("2027-01", draft(200));
  await saved("2027-02", draft(300));
  await saved("2027-01", {
    buffer: 5,
    items: [{ categoryId: dining.id, amount: 400 }],
  });
  expect(await amounts()).toEqual([
    ["2026-12", 0, "おやつ 100"],
    ["2027-01", 5, "カフェ 400"],
  ]);
});

test("カテゴリの予算をすべて外せる", async () => {
  await saved("2027-01", draft(100));
  await saved("2027-02", { buffer: 0, items: [] });
  expect(await amounts()).toEqual([
    ["2027-01", 0, "おやつ 100"],
    ["2027-02", 0],
  ]);
});

test("カテゴリが100を超えても、1度に保存できる", async () => {
  // 1件ずつ作ると時間がかかるので、直接入れる。
  await env.DB.prepare(
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 101)
      INSERT INTO categories(id, group_id, kind, name, color, sort_order)
      SELECT 'many-' || i, ?, 'expense', 'many', 'red', 1000 + i FROM n`,
  )
    .bind(group.id)
    .run();
  const items = Array.from({ length: 101 }, (_, i) => ({
    categoryId: `many-${i + 1}`,
    amount: i + 1,
  }));
  expect((await saved("2027-01", { buffer: 0, items })).items).toHaveLength(
    101,
  );
});

test("使えないカテゴリがあれば409で断り、元の予算を変えない", async () => {
  await saved("2027-01", draft(100, 10));
  await saved("2027-02", draft(200, 20));
  const before = await amounts();
  const income = await createCategory("給与", { kind: "income" });
  const other = await createGroup(USER2);
  const others = await createCategory("他", {
    cookie: USER2,
    groupId: other.id,
  });

  for (const categoryId of [income.id, others.id, "missing"]) {
    const res = await save("2027-01", {
      buffer: 999,
      items: [
        { categoryId: food.id, amount: 1 },
        { categoryId, amount: 1 },
      ],
    });
    expect(res.status).toBe(409);
    expect(await amounts()).toEqual(before);
  }
});

test("正しくない金額、重なったカテゴリ、開けない月を断る", async () => {
  const item = { categoryId: food.id, amount: 1 };
  for (const body of [
    draft(0),
    draft(1.5),
    draft(100_000_000),
    draft(1, -1),
    draft(1, 100_000_000),
    { items: [item] },
    { buffer: 0 },
    { buffer: 0, items: [item, item] },
  ]) {
    expect((await save("2027-01", body)).status).toBe(400);
  }
  for (const month of ["1999-12", "2100-01", "2027-13", "x"]) {
    expect((await save(month, draft(1))).status).toBe(404);
  }
  expect(await list()).toEqual([]);
});

test("ほかのグループの予算は、読むことも変えることもできない", async () => {
  await saved("2027-01", draft(100));
  await createGroup(USER2);
  const res = await send(`/api/groups/${group.id}/budgets`, { cookie: USER2 });
  expect(res.status).toBe(404);
  expect((await save("2027-01", draft(1), USER2)).status).toBe(404);
  expect(await amounts()).toEqual([["2027-01", 0, "おやつ 100"]]);
});

test("ほかのグループの予算は、保存しても変わらない", async () => {
  await saved("2027-02", draft(100));
  const home = group;
  group = await createGroup(USER2);
  expect((await save("2027-01", { buffer: 5, items: [] }, USER2)).status).toBe(
    200,
  );
  group = home;
  expect(await amounts()).toEqual([["2027-02", 0, "おやつ 100"]]);
});

test("カテゴリを削除すると、過去の月の分も含めて、その予算だけが消える", async () => {
  for (const month of ["2026-12", "2027-01"]) {
    await saved(month, {
      buffer: 10,
      items: [
        { categoryId: food.id, amount: 100 },
        { categoryId: dining.id, amount: 200 },
      ],
    });
  }
  const res = await send(`/api/groups/${group.id}/categories/${food.id}`, {
    method: "DELETE",
    cookie: USER1,
  });
  expect(res.status).toBe(204);
  expect(await amounts()).toEqual([
    ["2026-12", 10, "カフェ 200"],
    ["2027-01", 10, "カフェ 200"],
  ]);
});

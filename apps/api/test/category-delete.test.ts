import { env } from "cloudflare:workers";
import type {
  AccountBookResponse,
  CategoriesResponse,
  Category,
  Event,
  FixedCost,
  Group,
  Transaction,
} from "@lifelog/contract";
import { beforeEach, expect, test } from "vitest";
import { interruptBefore } from "./interrupt-before";
import { type SendOptions, send } from "./send";

const USER1 = "lifelog_local_user=user1%40example.com";
const USER2 = "lifelog_local_user=user2%40example.com";

let group: Group;

const api = (path: string, options: SendOptions = {}) =>
  send(`/api/groups/${group.id}${path}`, { cookie: USER1, ...options });
const createGroup = async (cookie: string) =>
  (
    await send("/api/groups", {
      method: "POST",
      cookie,
      body: { name: "家", displayName: "たろう" },
    })
  ).json<Group>();
const create = async <T>(path: string, body: object) => {
  const res = await api(path, { method: "POST", body });
  expect(res.status).toBe(201);
  return res.json<T>();
};
const read = async <T>(path: string) => {
  const res = await api(path);
  expect(res.status).toBe(200);
  return res.json<T>();
};

const category = (name: string, kind = "expense") =>
  create<Category>("/categories", { kind, name, color: "red" });
const hide = async ({ id }: Category) => {
  const res = await api(`/categories/${id}/visibility`, {
    method: "PUT",
    body: { hidden: true },
  });
  expect(res.status).toBe(200);
};
const categoryNames = async (kind = "expense") =>
  (await read<CategoriesResponse>(`/categories?kind=${kind}`)).categories.map(
    ({ name }) => name,
  );
const usage = ({ id }: Category) => read(`/categories/${id}/usage`);
const remove = ({ id }: Category, moveTo?: string, options?: SendOptions) =>
  api(
    `/categories/${id}${moveTo === undefined ? "" : `?moveTo=${encodeURIComponent(moveTo)}`}`,
    { method: "DELETE", ...options },
  );

const single = () => ({ method: "single", memberId: group.myMemberId });
const expense = ({ id: categoryId }: Category, amount = 1000) =>
  create<Transaction>("/transactions", {
    id: crypto.randomUUID(),
    kind: "expense",
    amount,
    date: "2027-01-12",
    categoryId,
    split: single(),
    note: null,
  });
const event = ({ id: categoryId }: Category) =>
  create<Event>("/events", {
    id: crypto.randomUUID(),
    title: "予定",
    memberId: null,
    categoryId,
    startDate: "2027-01-12",
    endDate: "2027-01-12",
    startTime: null,
    endTime: null,
    location: null,
    note: null,
    recurrence: "none",
    recurrenceUntil: null,
  });
const readEvent = ({ id }: Event) => read<Event>(`/events/${id}`);
const accountBook = async () =>
  (
    await read<AccountBookResponse>(
      "/account-book?from=2027-01-01&to=2027-03-31",
    )
  ).entries;

const expectConflict = async (res: Response) => {
  expect(res.status).toBe(409);
  expect(await res.json()).toEqual({ error: { code: "version_conflict" } });
};

beforeEach(async () => {
  for (const table of [
    "events",
    "transactions",
    "fixed_costs",
    "categories",
    "memberships",
    "groups",
    "users",
  ]) {
    await env.DB.prepare(`DELETE FROM ${table}`).run();
  }
  group = await createGroup(USER1);
  // 最初から入っているカテゴリは使わない。
  await env.DB.prepare("DELETE FROM categories").run();
});

test("使っていないカテゴリは、非表示でも、移す先なしで削除できる", async () => {
  const [food, old] = [await category("食費"), await category("旧")];
  await hide(old);
  expect(await usage(old)).toEqual({ records: 0, fixedCosts: 0 });

  expect((await remove(old)).status).toBe(204);
  expect(await categoryNames()).toEqual(["食費"]);
  expect((await remove(food)).status).toBe(204);
  expect(await categoryNames()).toEqual([]);
  expect((await remove(food)).status).toBe(404);
});

test("支出と、固定費の過去の月の内容も移し、カテゴリのほかは変えない", async () => {
  const [medical, old, food] = [
    await category("医療"),
    await category("医療費"),
    await category("食費"),
  ];
  const [first, , kept] = [
    await expense(old, 3000),
    await expense(old, 500),
    await expense(food, 800),
  ];
  const content = {
    name: "保険",
    amount: 2000,
    categoryId: old.id,
    split: single(),
    dayOfMonth: 5,
  };
  const cost = await create<FixedCost>("/fixed-costs", {
    ...content,
    id: crypto.randomUUID(),
    startMonth: "2027-01",
  });
  // 今の内容では使っていないが、1月と2月の内容で使っている。
  const changed = await api(`/fixed-costs/${cost.id}`, {
    method: "PUT",
    body: {
      ...content,
      categoryId: food.id,
      effectiveMonth: "2027-03",
      version: cost.version,
    },
  });
  expect(changed.status).toBe(200);
  await hide(old);
  const before = await accountBook();
  expect(await usage(old)).toEqual({ records: 2, fixedCosts: 1 });

  expect((await remove(old, medical.id)).status).toBe(204);

  expect(await categoryNames()).toEqual(["医療", "食費"]);
  expect(await usage(medical)).toEqual({ records: 2, fixedCosts: 1 });
  expect(await accountBook()).toEqual(
    before.map((entry) =>
      entry.category.id === old.id
        ? { ...entry, category: { id: medical.id, name: "医療", color: "red" } }
        : entry,
    ),
  );
  expect(await read(`/transactions/${first.id}`)).toEqual({
    ...first,
    categoryId: medical.id,
    category: { name: "医療", color: "red" },
  });
  expect(await read(`/transactions/${kept.id}`)).toEqual(kept);
});

test("予定は、ほかのカテゴリにも、カテゴリなしにも移せる", async () => {
  const [trip, outing, work] = [
    await category("旅行", "event"),
    await category("おでかけ", "event"),
    await category("仕事", "event"),
  ];
  const [first, second] = [await event(trip), await event(work)];
  expect(await usage(trip)).toEqual({ records: 1, fixedCosts: 0 });

  expect((await remove(trip, outing.id)).status).toBe(204);
  expect(await readEvent(first)).toEqual({
    ...first,
    categoryId: outing.id,
    category: { name: "おでかけ", color: "red" },
  });
  expect((await remove(work, "none")).status).toBe(204);
  expect(await readEvent(second)).toEqual({
    ...second,
    categoryId: null,
    category: null,
  });
  expect((await readEvent(first)).categoryId).toBe(outing.id);
  expect(await categoryNames("event")).toEqual(["おでかけ"]);
});

test("使っているカテゴリは、移せる先がなければ断り、何も変えない", async () => {
  const old = await category("旧");
  const record = await expense(old);
  const hidden = await category("非表示");
  await hide(hidden);
  const [salary, trip] = [
    await category("給与", "income"),
    await category("旅行", "event"),
  ];
  const other = await createGroup(USER2);
  const res = await send(`/api/groups/${other.id}/categories`, {
    method: "POST",
    cookie: USER2,
    body: { kind: "expense", name: "食費", color: "red" },
  });
  const others = await res.json<Category>();

  for (const moveTo of [
    undefined,
    // 家計簿の記録には、カテゴリが必ず要る。
    "none",
    "missing",
    old.id,
    hidden.id,
    salary.id,
    trip.id,
    others.id,
  ]) {
    await expectConflict(await remove(old, moveTo));
  }
  expect(await categoryNames()).toEqual(["旧", "非表示"]);
  expect(await read(`/transactions/${record.id}`)).toEqual(record);
});

test("ほかのグループのカテゴリは、件数を見ることも、削除することもできない", async () => {
  const food = await category("食費");
  const other = await createGroup(USER2);
  for (const [method, path] of [
    ["GET", `${food.id}/usage`],
    ["DELETE", food.id],
  ]) {
    const res = await send(`/api/groups/${other.id}/categories/${path}`, {
      method,
      cookie: USER2,
    });
    expect(res.status).toBe(404);
  }
  expect(await categoryNames()).toEqual(["食費"]);
});

test("削除する直前に記録が増えたら、移す先がなければ断り、あれば一緒に移す", async () => {
  const [medical, old] = [await category("医療"), await category("旧")];
  const db = () =>
    interruptBefore('delete from "categories"', () => expense(old));

  await expectConflict(await remove(old, undefined, { db: db() }));
  expect(await usage(old)).toEqual({ records: 1, fixedCosts: 0 });
  expect((await remove(old, medical.id, { db: db() })).status).toBe(204);
  expect(await usage(medical)).toEqual({ records: 2, fixedCosts: 0 });
});

test("削除する直前に移す先が非表示になったら、断って何も変えない", async () => {
  const [medical, old] = [await category("医療"), await category("旧")];
  await expense(old);

  await expectConflict(
    await remove(old, medical.id, {
      db: interruptBefore('update "events"', () => hide(medical)),
    }),
  );
  expect(await usage(old)).toEqual({ records: 1, fixedCosts: 0 });
  expect(await usage(medical)).toEqual({ records: 0, fixedCosts: 0 });
});

test("編集している間にカテゴリが削除されたら、選び直すように断る", async () => {
  const [medical, old] = [await category("医療"), await category("旧")];
  const record = await expense(old);
  expect((await remove(old, medical.id)).status).toBe(204);

  const save = (categoryId: string) =>
    api(`/transactions/${record.id}`, {
      method: "PUT",
      body: {
        kind: "expense",
        amount: 2000,
        date: record.date,
        categoryId,
        split: single(),
        note: null,
        version: record.version,
      },
    });
  const refused = await save(old.id);
  expect(refused.status).toBe(400);
  expect(await refused.json()).toMatchObject({
    error: { code: "validation_failed", fields: [{ path: "categoryId" }] },
  });
  expect((await save(medical.id)).status).toBe(200);
});

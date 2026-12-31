import { env } from "cloudflare:workers";
import type {
  AccountBookResponse,
  Category,
  EventsResponse,
  Group,
  TodosResponse,
} from "@lifelog/contract";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { send } from "./send";

const USER1 = "lifelog_local_user=user1%40example.com";
const USER2 = "lifelog_local_user=user2%40example.com";

type Owner = { cookie: string; groupId: string };
type Kind = "events" | "todos" | "account-book";

let group: Group;

const createGroup = async (cookie: string) => {
  const res = await send("/api/groups", {
    method: "POST",
    cookie,
    body: { name: "家", displayName: "たろう" },
  });
  return res.json<Group>();
};

const create = async <T extends { id: string }>(
  path: string,
  body: object,
  { cookie, groupId }: Owner = { cookie: USER1, groupId: group.id },
) => {
  const res = await send(`/api/groups/${groupId}/${path}`, {
    method: "POST",
    cookie,
    body: { id: crypto.randomUUID(), ...body },
  });
  expect(res.status).toBe(201);
  return res.json<T>();
};
const createCategory = (kind: string, name: string, owner?: Owner) =>
  create<Category>("categories", { kind, name, color: "sky" }, owner);
const createEvent = (title: string, change: object = {}, owner?: Owner) =>
  create(
    "events",
    {
      title,
      memberId: null,
      categoryId: null,
      startDate: "2027-01-10",
      endDate: "2027-01-10",
      startTime: null,
      endTime: null,
      location: null,
      note: null,
      recurrence: "none",
      recurrenceUntil: null,
      ...change,
    },
    owner,
  );
const createTodo = (title: string, change: object = {}, owner?: Owner) =>
  create(
    "todos",
    {
      title,
      dueDate: null,
      memberId: null,
      eventId: null,
      note: null,
      ...change,
    },
    owner,
  );
const createExpense = (
  { id }: Category,
  note: string | null,
  change: object = {},
  owner?: Owner,
) =>
  create(
    "transactions",
    {
      kind: "expense",
      amount: 1000,
      date: "2027-01-10",
      categoryId: id,
      split: { method: "single", memberId: group.myMemberId },
      note,
      ...change,
    },
    owner,
  );
const createFixedCost = ({ id }: Category, name: string, change: object = {}) =>
  create("fixed-costs", {
    name,
    amount: 900,
    categoryId: id,
    split: { method: "single", memberId: group.myMemberId },
    dayOfMonth: 27,
    startMonth: "2026-11",
    ...change,
  });

type Query = Record<string, string | string[]>;
const request = (kind: Kind, query: Query, cookie = USER1) => {
  const params = new URLSearchParams(
    Object.entries(query).flatMap(([name, value]) =>
      [value].flat().map((one) => [name, one]),
    ),
  );
  return send(`/api/groups/${group.id}/${kind}/search?${params}`, { cookie });
};
/** 見つかった予定とTodoの名前か、明細のメモか固定費の名前。 */
const search = async (kind: Kind, query: Query) => {
  const res = await request(kind, query);
  expect(res.status).toBe(200);
  const body =
    await res.json<
      Partial<EventsResponse & TodosResponse & AccountBookResponse>
    >();
  return [
    ...(body.events ?? []).map(({ title }) => title),
    ...(body.todos ?? []).map(({ title }) => title),
    ...(body.entries ?? []).map(({ source, note, date }) =>
      source.type === "fixedCost" ? `${source.name} ${date}` : note,
    ),
  ].sort();
};

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-14T12:00:00+09:00"));
  for (const table of [
    "fixed_cost_shares",
    "fixed_cost_revisions",
    "fixed_costs",
    "transaction_shares",
    "transactions",
    "todos",
    "events",
    "categories",
    "memberships",
    "groups",
    "users",
  ]) {
    await env.DB.prepare(`DELETE FROM ${table}`).run();
  }
  group = await createGroup(USER1);
});
afterEach(() => {
  vi.useRealTimers();
});

test("予定を、名前、場所、メモ、カテゴリの名前から探す", async () => {
  const travel = await createCategory("event", "沖縄の旅");
  await createEvent("沖縄旅行");
  await createEvent("場所にある", { location: "沖縄県那覇市" });
  await createEvent("メモにある", { note: "お土産\n沖縄のお菓子" });
  await createEvent("カテゴリにある", { categoryId: travel.id });
  await createEvent("どこにもない", { location: "京都", note: "北海道" });

  expect(await search("events", { q: "沖縄" })).toEqual(
    ["カテゴリにある", "メモにある", "場所にある", "沖縄旅行"].sort(),
  );
});

test("Todoを、名前とメモから探し、完了したものも返す", async () => {
  await createTodo("ホテルを予約");
  const done = await createTodo("メモにある", { note: "ホテルの電話番号" });
  await createTodo("どこにもない");
  await send(`/api/groups/${group.id}/todos/${done.id}/completion`, {
    method: "PUT",
    cookie: USER1,
    body: { completed: true },
  });

  expect(await search("todos", { q: "ホテル" })).toEqual(
    ["ホテルを予約", "メモにある"].sort(),
  );
});

test("明細を、メモとカテゴリの名前から探し、負担額も返す", async () => {
  const [travel, food] = [
    await createCategory("expense", "旅行"),
    await createCategory("expense", "食事"),
  ];
  await createExpense(travel, null);
  await createExpense(food, "旅行のおやつ");
  await createExpense(food, "スーパー");

  const res = await request("account-book", { q: "旅行" });
  const { entries } = await res.json<AccountBookResponse>();
  expect(entries.map(({ note }) => note).sort()).toEqual(
    [null, "旅行のおやつ"].sort(),
  );
  for (const { shares } of entries) {
    expect(shares).toEqual([{ memberId: group.myMemberId, amount: 1000 }]);
  }
});

test("固定費を名前とカテゴリの名前から探し、これまでの分と次の1回を返す", async () => {
  const home = await createCategory("expense", "住まい");
  const other = await createCategory("expense", "そのほか");
  await createFixedCost(home, "家賃");
  await createFixedCost(other, "住まいの保険", { dayOfMonth: 5 });
  await createFixedCost(other, "動画");

  expect(await search("account-book", { q: "住まい" })).toEqual(
    [
      "家賃 2026-11-27",
      "家賃 2026-12-27",
      "家賃 2027-01-27",
      "住まいの保険 2026-11-05",
      "住まいの保険 2026-12-05",
      "住まいの保険 2027-01-05",
      "住まいの保険 2027-02-05",
    ].sort(),
  );
});

test("固定費の今日は、日本の日付で決める", async () => {
  // 協定世界時では、まだ1月27日。
  vi.setSystemTime(new Date("2027-01-28T00:30:00+09:00"));
  await createFixedCost(await createCategory("expense", "住まい"), "家賃");

  expect(await search("account-book", { from: "2027-01-01" })).toEqual([
    "家賃 2027-01-27",
    "家賃 2027-02-27",
  ]);
});

test("英字の大文字と小文字を区別せず、記号はただの文字として探す", async () => {
  await createTodo("Netflixを解約");
  await createTodo("20%引きの券");
  await createTodo("2000円引きの券");

  expect(await search("todos", { q: "NETFLIX" })).toEqual(["Netflixを解約"]);
  expect(await search("todos", { q: "0%引" })).toEqual(["20%引きの券"]);
  expect(await search("todos", { q: "20_" })).toEqual([]);
});

test("前後の空白は除き、空白だけなら言葉なしとして探す", async () => {
  await createTodo("ホテルを予約");
  await createTodo("牛乳");

  expect(await search("todos", { q: "　ホテル " })).toEqual(["ホテルを予約"]);
  expect(await search("todos", { q: " 　" })).toHaveLength(2);
  expect(await search("todos", {})).toHaveLength(2);
});

test("100文字の日本語でも探せて、それより長ければ断る", async () => {
  const title = "あ".repeat(100);
  await createTodo(title);
  await createEvent(title);

  expect(await search("todos", { q: title })).toEqual([title]);
  expect(await search("events", { q: title })).toEqual([title]);
  expect(await search("account-book", { q: title })).toEqual([]);
  for (const kind of ["todos", "events", "account-book"] as const) {
    expect((await request(kind, { q: `${title}あ` })).status).toBe(400);
  }
});

test("カテゴリで絞り、言葉と期間を組み合わせる", async () => {
  const [trip, hospital] = [
    await createCategory("event", "旅行"),
    await createCategory("event", "病院"),
  ];
  await createEvent("沖縄", { categoryId: trip.id });
  await createEvent("歯医者", { categoryId: hospital.id });
  await createEvent("カテゴリなし");
  await createEvent("去年の沖縄", {
    categoryId: trip.id,
    startDate: "2026-12-30",
    endDate: "2026-12-31",
  });

  expect(await search("events", { category: trip.id })).toEqual(
    ["沖縄", "去年の沖縄"].sort(),
  );
  expect(
    await search("events", { category: [trip.id, hospital.id] }),
  ).toHaveLength(3);
  // 1つの問い合わせに渡せる値は100個までなので、それより多くしておく。
  const unknown = Array.from({ length: 120 }, (_, i) => `x${i}`);
  expect(
    await search("events", {
      q: "沖縄",
      category: [...unknown, trip.id],
      from: "2027-01-01",
    }),
  ).toEqual(["沖縄"]);
  expect(
    await search("events", { q: "沖縄", from: "2026-12-31", to: "2026-12-31" }),
  ).toEqual(["去年の沖縄"]);
});

test("明細と固定費も、カテゴリと期間で絞る", async () => {
  const [home, food] = [
    await createCategory("expense", "住まい"),
    await createCategory("expense", "食事"),
  ];
  await createExpense(food, "1月");
  await createExpense(food, "12月", { date: "2026-12-31" });
  await createExpense(home, "電球");
  await createFixedCost(home, "家賃");

  expect(await search("account-book", { category: food.id })).toEqual(
    ["1月", "12月"].sort(),
  );
  expect(
    await search("account-book", { category: home.id, from: "2027-01-01" }),
  ).toEqual(["家賃 2027-01-27", "電球"].sort());
  expect(await search("account-book", { to: "2026-12-31" })).toEqual(
    ["12月", "家賃 2026-11-27", "家賃 2026-12-27"].sort(),
  );
});

test("繰り返しの予定は、期間にかかる可能性があれば1件で返す", async () => {
  await createEvent("ゴミの日", {
    startDate: "2020-01-06",
    endDate: "2020-01-06",
    recurrence: "weekly",
  });
  await createEvent("終わったゴミの日", {
    startDate: "2020-01-06",
    endDate: "2020-01-06",
    recurrence: "weekly",
    recurrenceUntil: "2021-01-01",
  });

  expect(await search("events", { q: "ゴミ", from: "2027-01-01" })).toEqual([
    "ゴミの日",
  ]);
});

test("ほかのグループの記録は返さない", async () => {
  const other = await createGroup(USER2);
  const owner = { cookie: USER2, groupId: other.id };
  const category = await createCategory("expense", "秘密", owner);
  await createEvent("秘密", {}, owner);
  await createTodo("秘密", {}, owner);
  await createExpense(
    category,
    "秘密",
    { split: { method: "single", memberId: other.myMemberId } },
    owner,
  );

  for (const kind of ["events", "todos", "account-book"] as const) {
    expect(await search(kind, { q: "秘密" })).toEqual([]);
    expect((await request(kind, { q: "秘密" }, USER2)).status).toBe(404);
  }
  expect(await search("account-book", { category: category.id })).toEqual([]);
});

test.each<Query>([
  { from: "2027-02-30" },
  { to: "2027-1-1" },
  { from: "2027-01-02", to: "2027-01-01" },
])("期間 %o は断る", async (query) => {
  expect((await request("events", query)).status).toBe(400);
  expect((await request("account-book", query)).status).toBe(400);
});

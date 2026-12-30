import { env } from "cloudflare:workers";
import {
  type AccountBookResponse,
  type CategoriesResponse,
  type Group,
  type MonthlyTotalsResponse,
  monthlyTotalsResponseSchema,
  totalsOf,
} from "@lifelog/contract";
import { beforeEach, expect, test } from "vitest";
import { send } from "./send";

const USER1 = "lifelog_local_user=user1%40example.com";
const PARTNER = "partner-member";

let group: Group;

const call = (method: string, rest: string, body?: object) =>
  send(`/api/groups/${group.id}/${rest}`, { method, cookie: USER1, body });
const create = async (path: string, body: object) => {
  const res = await call("POST", path, { id: crypto.randomUUID(), ...body });
  expect(res.status).toBe(201);
};
const categoryId = async (kind: string) => {
  const res = await call("GET", `categories?kind=${kind}`);
  return (await res.json<CategoriesResponse>()).categories[0]?.id;
};
const totals = async (year: number) => {
  const res = await call("GET", `monthly-totals?year=${year}`);
  expect(res.status).toBe(200);
  const body = await res.json<MonthlyTotalsResponse>();
  expect(monthlyTotalsResponseSchema.parse(body)).toEqual(body);
  return body.months;
};

beforeEach(async () => {
  for (const table of [
    "fixed_cost_shares",
    "fixed_cost_revisions",
    "fixed_costs",
    "transaction_shares",
    "transactions",
    "categories",
    "memberships",
    "groups",
    "users",
  ]) {
    await env.DB.prepare(`DELETE FROM ${table}`).run();
  }
  const res = await send("/api/groups", {
    method: "POST",
    cookie: USER1,
    body: { name: "家", displayName: "たろう" },
  });
  group = await res.json<Group>();
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO users(id, email, created_at) VALUES('partner', 'partner@example.com', '2099-01-01T00:00:00.000Z')",
    ),
    env.DB.prepare(
      "INSERT INTO memberships(id, group_id, user_id, display_name, color, created_at) VALUES(?, ?, 'partner', 'はなこ', 'green', '2099-01-01T00:00:00.000Z')",
    ).bind(PARTNER, group.id),
  ]);
});

test("固定費とメンバーの負担額も含めて、各月の家計簿の合計と同じになる", async () => {
  const expense = { categoryId: await categoryId("expense"), note: null };
  const income = { categoryId: await categoryId("income"), note: null };
  const me = group.myMemberId;
  await create("transactions", {
    ...expense,
    kind: "expense",
    amount: 101,
    date: "2026-11-30",
    split: { method: "half" },
  });
  await create("transactions", {
    ...income,
    kind: "income",
    amount: 5000,
    date: "2026-12-31",
    memberId: PARTNER,
  });
  // 次の年は入らない。
  await create("transactions", {
    ...income,
    kind: "income",
    amount: 1,
    date: "2027-01-01",
    memberId: me,
  });
  await create("fixed-costs", {
    name: "家賃",
    amount: 900,
    categoryId: expense.categoryId,
    split: { method: "single", memberId: me },
    dayOfMonth: 31,
    startMonth: "2026-11",
  });

  const months = await totals(2026);
  expect(months).toHaveLength(12);
  expect(months[9]?.all).toEqual({ expense: 0, income: 0 });
  expect(months[10]).toEqual({
    month: "2026-11",
    all: { expense: 1001, income: 0 },
    members: [
      { memberId: me, expense: 951, income: 0 },
      { memberId: PARTNER, expense: 50, income: 0 },
    ],
  });
  for (const { month, all, members } of months.slice(10)) {
    const last = month === "2026-11" ? 30 : 31;
    const res = await call(
      "GET",
      `account-book?from=${month}-01&to=${month}-${last}`,
    );
    const { entries } = await res.json<AccountBookResponse>();
    expect(totalsOf(entries)).toMatchObject(all);
    for (const { memberId, ...own } of members) {
      expect(totalsOf(entries, memberId)).toMatchObject(own);
    }
  }
});

test.each(["", "?year=", "?year=1999", "?year=2100", "?year=20x6"])(
  "年「%s」は断る",
  async (query) => {
    expect((await call("GET", `monthly-totals${query}`)).status).toBe(400);
  },
);

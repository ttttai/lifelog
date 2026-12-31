import { env } from "cloudflare:workers";
import type { CategoriesResponse, Category, Group } from "@lifelog/contract";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { type SendOptions, send } from "./send";

const USER1 = "lifelog_local_user=user1%40example.com";
const USER2 = "lifelog_local_user=user2%40example.com";

let group: Group;

const createGroup = async (cookie: string) =>
  (
    await send("/api/groups", {
      method: "POST",
      cookie,
      body: { name: "家", displayName: "たろう" },
    })
  ).json<Group>();
const api = (path: string, options: SendOptions = {}, to = group) =>
  send(`/api/groups/${to.id}${path}`, { cookie: USER1, ...options });
const create = async <T>(
  path: string,
  body: object,
  to = group,
  cookie = USER1,
) => {
  const res = await api(path, { method: "POST", body, cookie }, to);
  expect(res.status).toBe(201);
  return res.json<T>();
};
const category = (name: string, kind = "expense", to = group, cookie = USER1) =>
  create<Category>("/categories", { kind, name, color: "red" }, to, cookie);
const spend = (
  { id: categoryId }: Category,
  date = "2027-01-12",
  to = group,
  cookie = USER1,
) =>
  create(
    "/transactions",
    {
      id: crypto.randomUUID(),
      kind: "expense",
      amount: 1000,
      date,
      categoryId,
      split: { method: "single", memberId: to.myMemberId },
      note: null,
    },
    to,
    cookie,
  );
const earn = ({ id: categoryId }: Category) =>
  create("/transactions", {
    id: crypto.randomUUID(),
    kind: "income",
    amount: 1000,
    date: "2027-01-12",
    categoryId,
    memberId: group.myMemberId,
    note: null,
  });
const frequent = async (kind = "expense") => {
  const res = await api(`/categories/frequent?kind=${kind}`);
  expect(res.status).toBe(200);
  return (await res.json<CategoriesResponse>()).categories
    .map(({ name }) => name)
    .join("");
};
const createAll = async (names: string, kind = "expense") => {
  const created: Record<string, Category> = {};
  for (const name of names) created[name] = await category(name, kind);
  return (name: string) => {
    const found = created[name];
    if (!found) throw new Error(`${name}がありません`);
    return found;
  };
};

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-14T03:00:00Z"));
  for (const table of [
    "transaction_shares",
    "transactions",
    "fixed_cost_shares",
    "fixed_cost_revisions",
    "fixed_costs",
    "categories",
    "memberships",
    "groups",
    "users",
  ]) {
    await env.DB.prepare(`DELETE FROM ${table}`).run();
  }
  group = await createGroup(USER1);
  await env.DB.prepare("DELETE FROM categories").run();
});

afterEach(() => {
  vi.useRealTimers();
});

test("多く使った7つを、設定の順で返す", async () => {
  const of = await createAll("ABCDEFGHI");
  expect(await frequent()).toBe("ABCDEFG");

  await spend(of("I"));
  await spend(of("I"));
  await spend(of("H"));
  expect(await frequent()).toBe("ABCDEHI");
});

test("3か月前の同じ日から今日までの記録だけを数える", async () => {
  const of = await createAll("ABCDEFGHI");
  await spend(of("H"), "2026-10-13");
  await spend(of("I"), "2027-01-15");
  expect(await frequent()).toBe("ABCDEFG");

  await spend(of("H"), "2026-10-14");
  await spend(of("I"), "2027-01-14");
  expect(await frequent()).toBe("ABCDEHI");
});

test("非表示のカテゴリは返さない", async () => {
  const of = await createAll("ABCDEFGH");
  await spend(of("A"));
  const res = await api(`/categories/${of("A").id}/visibility`, {
    method: "PUT",
    body: { hidden: true },
  });
  expect(res.status).toBe(200);

  expect(await frequent()).toBe("BCDEFGH");
});

test("収入は、収入のカテゴリと記録だけで決まる", async () => {
  await createAll("ABC");
  const of = await createAll("STUVWXYZ", "income");
  await earn(of("Z"));

  expect(await frequent("income")).toBe("STUVWXZ");
  expect(await frequent()).toBe("ABC");
});

test("固定費と、ほかのグループの記録は数えない", async () => {
  const of = await createAll("ABCDEFGH");
  await create("/fixed-costs", {
    id: crypto.randomUUID(),
    name: "家賃",
    amount: 1000,
    categoryId: of("H").id,
    dayOfMonth: 1,
    split: { method: "single", memberId: group.myMemberId },
    startMonth: "2026-11",
  });
  const other = await createGroup(USER2);
  await spend(
    await category("他", "expense", other, USER2),
    undefined,
    other,
    USER2,
  );

  expect(await frequent()).toBe("ABCDEFG");
});

test("予定のカテゴリは断り、ほかのグループには見せない", async () => {
  expect((await api("/categories/frequent?kind=event")).status).toBe(400);
  expect(
    (await api("/categories/frequent?kind=expense", { cookie: USER2 })).status,
  ).toBe(404);
});

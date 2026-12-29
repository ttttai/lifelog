import { env } from "cloudflare:workers";
import type { Category, FixedCost, Group, Todo } from "@lifelog/contract";
import { beforeEach, describe, expect, test } from "vitest";
import { interruptBefore } from "./interrupt-before";
import { send } from "./send";

const USER1 = "lifelog_local_user=user1%40example.com";
const USER2 = "lifelog_local_user=user2%40example.com";
const PARTNER = "partner-member";

type Saved = { id: string; version: number };
type Member = { cookie: string; group: Group; category: Category };

let mine: Member;
let other: Member;

const api = async <T>(
  { cookie, groupId }: { cookie: string; groupId?: string },
  path: string,
  method = "GET",
  body?: unknown,
) => {
  const base = groupId ? `/api/groups/${groupId}` : "/api";
  const res = await send(`${base}${path}`, { method, cookie, body });
  expect(res.ok).toBe(true);
  return (res.status === 204 ? undefined : await res.json()) as T;
};
const inMine = <T>(path: string, method?: string, body?: unknown) =>
  api<T>({ cookie: USER1, groupId: mine.group.id }, path, method, body);

const createCategory = (kind: string) =>
  inMine<Category>("/categories", "POST", { kind, name: "分類", color: "red" });
const hide = ({ id }: Category) =>
  inMine(`/categories/${id}/visibility`, "PUT", { hidden: true });

const signUp = async (cookie: string): Promise<Member> => {
  const group = await api<Group>({ cookie }, "/groups", "POST", {
    name: "家",
    displayName: "たろう",
  });
  const category = await api<Category>(
    { cookie, groupId: group.id },
    "/categories",
    "POST",
    { kind: "expense", name: "食費", color: "orange" },
  );
  return { cookie, group, category };
};
const joinPartner = () =>
  env.DB.batch([
    env.DB.prepare(
      "INSERT INTO users(id, email, created_at) VALUES('partner', 'partner@example.com', '2099-01-01T00:00:00.000Z')",
    ),
    env.DB.prepare(
      "INSERT INTO memberships(id, group_id, user_id, display_name, color, created_at) VALUES(?, ?, 'partner', 'はなこ', 'green', '2099-01-01T00:00:00.000Z')",
    ).bind(PARTNER, mine.group.id),
  ]);

const post = (
  resource: string,
  body: object,
  { member = mine, db }: { member?: Member; db?: D1Database } = {},
) =>
  send(`/api/groups/${member.group.id}/${resource}`, {
    method: "POST",
    cookie: member.cookie,
    body,
    db,
  });
const put = (resource: string, id: string, body: object, db?: D1Database) =>
  send(`/api/groups/${mine.group.id}/${resource}/${id}`, {
    method: "PUT",
    cookie: USER1,
    body,
    db,
  });
const saved = async <T = Saved>(
  response: Response | Promise<Response>,
  status: number,
) => {
  const res = await response;
  expect(res.status).toBe(status);
  return (await res.json()) as T;
};
const expectError = async (res: Response, code: string) => {
  expect(res.status).toBe(409);
  expect(await res.json()).toEqual({ error: { code } });
};

const TABLES = {
  events: ["events"],
  todos: ["todos"],
  transactions: ["transactions", "transaction_shares"],
  "fixed-costs": ["fixed_costs", "fixed_cost_revisions", "fixed_cost_shares"],
};
type Resource = keyof typeof TABLES;

/** 画面から見えない残りも比べるため、行をそのまま読む。 */
const rowsOf = async (resource: Resource) => {
  const rows = [];
  for (const table of TABLES[resource]) {
    rows.push((await env.DB.prepare(`SELECT * FROM ${table}`).all()).results);
  }
  return rows;
};

beforeEach(async () => {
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
  mine = await signUp(USER1);
  other = await signUp(USER2);
});

const eventDraft = {
  title: "温泉旅行",
  memberId: null as string | null,
  categoryId: null as string | null,
  startDate: "2027-01-10",
  endDate: "2027-01-10",
  startTime: null,
  endTime: null,
  location: null,
  note: null as string | null,
  recurrence: "none",
  recurrenceUntil: null,
};
const todoDraft = {
  title: "宿を予約する",
  dueDate: null,
  memberId: null as string | null,
  eventId: null as string | null,
  note: null as string | null,
};
const expenseDraft = ({ group, category }: Member) => ({
  kind: "expense",
  amount: 5000,
  date: "2027-01-22",
  categoryId: category.id,
  memberId: group.myMemberId,
  split: { method: "single", memberId: group.myMemberId } as object,
  note: null,
});
const fixedCostDraft = ({ group, category }: Member) => ({
  name: "家賃",
  amount: 98_000,
  categoryId: category.id,
  memberId: group.myMemberId,
  split: { method: "single", memberId: group.myMemberId } as object,
  dayOfMonth: 27,
  startMonth: "2027-01",
});

const KINDS: {
  name: string;
  resource: Resource;
  table: string;
  draft: (member: Member) => object;
  change: object;
  /** 更新のリクエストにするとき、作成と変わる項目。 */
  forUpdate?: object;
}[] = [
  {
    name: "予定",
    resource: "events",
    table: "events",
    draft: () => eventDraft,
    change: { title: "海" },
  },
  {
    name: "Todo",
    resource: "todos",
    table: "todos",
    draft: () => todoDraft,
    change: { title: "切符を買う" },
  },
  {
    name: "支出",
    resource: "transactions",
    table: "transactions",
    draft: expenseDraft,
    change: { amount: 700 },
  },
  {
    name: "固定費",
    resource: "fixed-costs",
    table: "fixed_costs",
    draft: fixedCostDraft,
    change: { amount: 99_000 },
    forUpdate: { effectiveMonth: "2027-01" },
  },
];

describe.each(KINDS)(
  "保存のやり直し: $name",
  ({ resource, table, draft, change, forUpdate }) => {
    const newRecord = (member = mine) => ({
      id: crypto.randomUUID() as string,
      ...draft(member),
    });

    test("作成: 画面が決めたidで作り、201を返す", async () => {
      const body = newRecord();

      expect(await saved(post(resource, body), 201)).toMatchObject({
        id: body.id,
        version: 1,
      });
    });

    test("作成: idがないか、UUIDでなければ断る", async () => {
      for (const id of [
        undefined,
        null,
        1,
        "",
        "abc",
        `${crypto.randomUUID()}0`,
      ]) {
        const res = await post(resource, { ...newRecord(), id });

        expect(res.status).toBe(400);
        expect(await res.json()).toMatchObject({
          error: { code: "validation_failed", fields: [{ path: "id" }] },
        });
      }
      expect((await rowsOf(resource))[0]).toEqual([]);
    });

    test("作成: 同じ内容をもう一度送ると、何も変えずに200で返す", async () => {
      const body = newRecord();
      const first = await saved(post(resource, body), 201);
      const rows = await rowsOf(resource);

      expect(await saved(post(resource, body), 200)).toEqual(first);
      expect(await rowsOf(resource)).toEqual(rows);
    });

    test("作成: versionが1なら、直した内容に置き換えて200で返す", async () => {
      const body = newRecord();
      await saved(post(resource, body), 201);
      const changed = { ...body, ...change };

      const replaced = await saved(post(resource, changed), 200);

      // 開いている編集画面が、置き換わる前の内容で上書きしないように、versionを上げる。
      expect(replaced).toMatchObject({ id: body.id, version: 2 });
      // もう一度同じものが届いても変わらない。
      const rows = await rowsOf(resource);
      expect(await saved(post(resource, changed), 200)).toEqual(replaced);
      expect(await rowsOf(resource)).toEqual(rows);

      // はじめからその内容で作ったものと、同じ行になる。
      const direct = await saved(
        post(resource, { ...changed, id: crypto.randomUUID() }),
        201,
      );
      expect(replaced).toEqual({ ...direct, id: body.id, version: 2 });
      for (const each of await rowsOf(resource)) {
        expect(each).toHaveLength(2);
      }
    });

    test("作成: versionが2以上なら、違う内容は409で、同じ内容はそのまま返す", async () => {
      const body = newRecord();
      await saved(post(resource, body), 201);
      const edited = await saved(
        put(resource, body.id, {
          ...body,
          ...change,
          ...forUpdate,
          version: 1,
        }),
        200,
      );
      const rows = await rowsOf(resource);

      await expectError(await post(resource, body), "version_conflict");
      expect(await saved(post(resource, { ...body, ...change }), 200)).toEqual(
        edited,
      );
      expect(await rowsOf(resource)).toEqual(rows);
    });

    test("作成: 別のグループにあるidは409で、相手の内容は返さず、変えない", async () => {
      const theirs = newRecord(other);
      await saved(post(resource, theirs, { member: other }), 201);
      const rows = await rowsOf(resource);

      await expectError(
        await post(resource, { ...newRecord(), id: theirs.id }),
        "id_taken",
      );
      expect(await rowsOf(resource)).toEqual(rows);
    });

    test("作成: 同じものが同時に届いても、1件だけ作る", async () => {
      const body = newRecord();
      const db = interruptBefore(`insert into "${table}"`, () =>
        post(resource, body),
      );

      const answer = await saved(post(resource, body, { db }), 200);

      expect(answer).toMatchObject({ id: body.id, version: 1 });
      expect((await rowsOf(resource))[0]).toHaveLength(1);
    });

    test("作成: 置き換える直前に相手が変えたら409で、相手の変更が残る", async () => {
      const body = newRecord();
      await saved(post(resource, body), 201);
      let rows: unknown;
      const db = interruptBefore(`update "${table}"`, async () => {
        const theirs = { ...body, note: "相手", name: "相手", ...forUpdate };
        await saved(put(resource, body.id, { ...theirs, version: 1 }), 200);
        rows = await rowsOf(resource);
      });

      await expectError(
        await post(resource, { ...body, ...change }, { db }),
        "version_conflict",
      );
      expect(await rowsOf(resource)).toEqual(rows);
    });

    test("更新: versionが1つだけ古く、同じ内容なら、成功として今の内容を返す", async () => {
      const body = newRecord();
      await saved(post(resource, body), 201);
      const update = { ...body, ...change, ...forUpdate, version: 1 };
      const first = await saved(put(resource, body.id, update), 200);
      const rows = await rowsOf(resource);

      expect(first.version).toBe(2);
      expect(await saved(put(resource, body.id, update), 200)).toEqual(first);
      expect(await rowsOf(resource)).toEqual(rows);
    });

    test("更新: versionが1つ古くて内容が違うか、2つ以上違えば409になる", async () => {
      const body = newRecord();
      await saved(post(resource, body), 201);
      const update = { ...body, ...change, ...forUpdate };
      await saved(put(resource, body.id, { ...update, version: 1 }), 200);

      await expectError(
        await put(resource, body.id, { ...body, ...forUpdate, version: 1 }),
        "version_conflict",
      );
      await expectError(
        await put(resource, body.id, { ...update, version: 3 }),
        "version_conflict",
      );
      await saved(
        put(resource, body.id, { ...body, ...forUpdate, version: 2 }),
        200,
      );
      await saved(put(resource, body.id, { ...update, version: 3 }), 200);
      await expectError(
        await put(resource, body.id, { ...update, version: 1 }),
        "version_conflict",
      );
    });

    test("更新: 同じものが同時に届いても、どちらも成功し、1回だけ変わる", async () => {
      const body = newRecord();
      await saved(post(resource, body), 201);
      const update = { ...body, ...change, ...forUpdate, version: 1 };
      let first: Saved | undefined;
      const db = interruptBefore(`update "${table}"`, async () => {
        first = await saved(put(resource, body.id, update), 200);
      });

      const answer = await saved(put(resource, body.id, update, db), 200);

      expect(answer.version).toBe(2);
      expect(answer).toEqual(first);
    });
  },
);

test("前後の空白や空のメモは、整えた後の内容で比べる", async () => {
  const event = { ...eventDraft, id: crypto.randomUUID(), title: " 旅行　" };
  const todo = {
    ...todoDraft,
    id: crypto.randomUUID(),
    title: " 宿 ",
    note: "",
  };

  for (const [resource, body] of [
    ["events", { ...event, note: " " }],
    ["todos", todo],
  ] as const) {
    const first = await saved(post(resource, body), 201);
    expect(await saved(post(resource, body), 200)).toEqual(first);
    const update = { ...body, title: " 変更 ", version: 1 };
    const updated = await saved(put(resource, body.id, update), 200);
    expect(await saved(put(resource, body.id, update), 200)).toEqual(updated);
  }
});

test("保存した後にカテゴリが非表示になっても、同じ内容のやり直しは成功する", async () => {
  const forEvent = await createCategory("event");
  const event = {
    ...eventDraft,
    id: crypto.randomUUID(),
    categoryId: forEvent.id,
  };
  const expense = { ...expenseDraft(mine), id: crypto.randomUUID() };
  const fixedCost = { ...fixedCostDraft(mine), id: crypto.randomUUID() };
  const requests = [
    ["events", event, { ...event, title: "変更" }],
    ["transactions", expense, { ...expense, amount: 1 }],
    [
      "fixed-costs",
      fixedCost,
      { ...fixedCost, amount: 1, effectiveMonth: "2027-01" },
    ],
  ] as const;
  for (const [resource, body] of requests) {
    await saved(post(resource, body), 201);
  }
  await hide(forEvent);
  await hide(mine.category);

  for (const [resource, body, changed] of requests) {
    expect((await saved(post(resource, body), 200)).version).toBe(1);
    // もともと付いているカテゴリなので、ほかを直したやり直しもできる。
    expect((await saved(post(resource, changed), 200)).version).toBe(2);
    const update = { ...changed, version: 1 };
    expect((await saved(put(resource, body.id, update), 200)).version).toBe(2);
  }
});

test("保存した後にメンバーがいなくなっても、同じ内容のやり直しは成功する", async () => {
  await joinPartner();
  const id = () => crypto.randomUUID() as string;
  const memberId = PARTNER;
  const split = { method: "single", memberId };
  const requests = [
    ["events", { ...eventDraft, id: id(), memberId }],
    ["todos", { ...todoDraft, id: id(), memberId }],
    ["transactions", { ...expenseDraft(mine), id: id(), memberId, split }],
    ["fixed-costs", { ...fixedCostDraft(mine), id: id(), memberId, split }],
  ] as const;
  const updates = [];
  for (const [resource, body] of requests) {
    const first = await saved(post(resource, body), 201);
    updates.push([resource, body, first] as const);
  }
  // メンバーを外す機能はないので、参加を確かめる問い合わせだけから見えなくする。
  const left = new Proxy(env.DB, {
    get(target, key) {
      if (key === "prepare") {
        return (sql: string) =>
          target.prepare(
            sql.replaceAll(
              'from "memberships"',
              `from (select * from "memberships" where "id" <> '${PARTNER}') as "memberships"`,
            ),
          );
      }
      const value = Reflect.get(target, key);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });

  for (const [resource, body, first] of updates) {
    // 新しくは作れない。
    const refused = await post(resource, { ...body, id: id() }, { db: left });
    expect(refused.status).toBe(400);
    const repeated = await saved(post(resource, body, { db: left }), 200);
    expect(repeated).toMatchObject({ id: first.id, version: 1 });
  }
});

describe("Todo", () => {
  test("相手が完了にした後にやり直しても、完了のまま残る", async () => {
    const body = { ...todoDraft, id: crypto.randomUUID() };
    await saved(post("todos", body), 201);
    const { completedAt } = await inMine<Todo>(
      `/todos/${body.id}/completion`,
      "PUT",
      { completed: true },
    );
    expect(completedAt).not.toBeNull();

    const changed = { ...body, title: "直した" };
    const update = { ...body, title: "編集した", version: 2 };
    for (const [request, version] of [
      [() => post("todos", body), 1],
      [() => post("todos", changed), 2],
      [() => put("todos", body.id, update), 3],
      [() => put("todos", body.id, update), 3],
    ] as const) {
      expect(await saved(request(), 200)).toMatchObject({
        completedAt,
        version,
      });
    }
  });

  test("保存した後に予定が消えたら、やり直しは予定が原因とわかる", async () => {
    const event = { ...eventDraft, id: crypto.randomUUID() };
    await saved(post("events", event), 201);
    const body = { ...todoDraft, id: crypto.randomUUID(), eventId: event.id };
    await saved(post("todos", body), 201);
    await inMine(`/events/${event.id}`, "DELETE");

    const res = await post("todos", body);

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      error: { fields: [{ path: "eventId" }] },
    });
    // 予定を外して保存すれば、同じTodoになる。
    await saved(post("todos", { ...body, eventId: null }), 200);
    expect((await rowsOf("todos"))[0]).toHaveLength(1);
  });
});

describe("負担額", () => {
  const shares = async (table: string) =>
    (
      await env.DB.prepare(
        `SELECT member_id, amount FROM ${table} ORDER BY amount DESC`,
      ).all<{ member_id: string; amount: number }>()
    ).results.map(({ member_id, amount }) => [member_id, amount]);

  test("支出を直してやり直すと、負担額も入れ替わる", async () => {
    await joinPartner();
    const me = mine.group.myMemberId;
    const body = { ...expenseDraft(mine), id: crypto.randomUUID() };
    await saved(post("transactions", body), 201);
    expect(await shares("transaction_shares")).toEqual([
      [me, 5000],
      [PARTNER, 0],
    ]);

    const half = { ...body, amount: 701, split: { method: "half" } };
    await saved(post("transactions", half), 200);
    expect(await shares("transaction_shares")).toEqual([
      [me, 351],
      [PARTNER, 350],
    ]);

    // 金額は同じで、負担額だけが違うものは、違う内容として扱う。
    const custom = (mineAmount: number) => ({
      ...half,
      split: {
        method: "custom",
        shares: [
          { memberId: me, amount: mineAmount },
          { memberId: PARTNER, amount: 701 - mineAmount },
        ],
      },
    });
    const update = { ...custom(1), version: 2 };
    await saved(put("transactions", body.id, update), 200);
    await saved(put("transactions", body.id, update), 200);
    await expectError(
      await put("transactions", body.id, { ...custom(2), version: 2 }),
      "version_conflict",
    );
    await expectError(
      await post("transactions", custom(2)),
      "version_conflict",
    );
    expect(await shares("transaction_shares")).toEqual([
      [PARTNER, 700],
      [me, 1],
    ]);
  });

  test("やり直す前に相手が参加しても、同じ内容なら、保存したときの負担額のまま", async () => {
    const expense = { ...expenseDraft(mine), id: crypto.randomUUID() };
    const fixedCost = { ...fixedCostDraft(mine), id: crypto.randomUUID() };
    await saved(post("transactions", expense), 201);
    await saved(post("fixed-costs", fixedCost), 201);
    await joinPartner();
    const me = mine.group.myMemberId;

    await saved(post("transactions", expense), 200);
    await saved(post("fixed-costs", fixedCost), 200);

    expect(await shares("transaction_shares")).toEqual([[me, 5000]]);
    expect(await shares("fixed_cost_shares")).toEqual([[me, 98_000]]);

    // 直した内容は、保存し直す時点のメンバーで分ける。
    await saved(post("transactions", { ...expense, amount: 1 }), 200);
    expect(await shares("transaction_shares")).toEqual([
      [me, 1],
      [PARTNER, 0],
    ]);
  });

  test("支出と収入の種類は、やり直しでも変えられず、負担額も足さない", async () => {
    const salary = await createCategory("income");
    const { split: _, ...common } = expenseDraft(mine);
    const id = crypto.randomUUID();
    const income = { ...common, id, kind: "income", categoryId: salary.id };
    const first = await saved(post("transactions", income), 201);
    expect(await saved(post("transactions", income), 200)).toEqual(first);

    const res = await post("transactions", { ...expenseDraft(mine), id });

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      error: { fields: [{ path: "kind" }] },
    });
    expect(await shares("transaction_shares")).toEqual([]);
  });
});

describe("固定費", () => {
  const months = ({ revisions }: FixedCost) =>
    revisions.map(({ effectiveMonth, amount }) => [effectiveMonth, amount]);
  const createRent = async () => {
    const body = { ...fixedCostDraft(mine), id: crypto.randomUUID() };
    await saved(post("fixed-costs", body), 201);
    return body;
  };
  const changeBody = (
    {
      startMonth: _,
      id: __,
      ...content
    }: Awaited<ReturnType<typeof createRent>>,
    effectiveMonth: string,
    version: number,
    change: object = {},
  ) => ({ ...content, effectiveMonth, version, ...change });

  test("始まる月を直してやり直すと、前の月の履歴を残さずに置き換える", async () => {
    const body = await createRent();

    for (const startMonth of ["2027-04", "2026-10"]) {
      const cost = { ...body, id: crypto.randomUUID() };
      await saved(post("fixed-costs", cost), 201);
      const replaced = await saved<FixedCost>(
        post("fixed-costs", { ...cost, startMonth }),
        200,
      );
      expect(months(replaced)).toEqual([[startMonth, 98_000]]);
    }
  });

  test("相手が途中の月から変えたか、終わりを決めた後の、作成のやり直しは409になる", async () => {
    const changed = await createRent();
    await saved(
      put(
        "fixed-costs",
        changed.id,
        changeBody(changed, "2027-04", 1, { amount: 1 }),
      ),
      200,
    );
    const ended = await createRent();
    await saved(
      put("fixed-costs", `${ended.id}/end`, {
        endMonth: "2027-05",
        version: 1,
      }),
      200,
    );
    const rows = await rowsOf("fixed-costs");

    for (const body of [changed, ended]) {
      await expectError(await post("fixed-costs", body), "version_conflict");
    }
    expect(await rowsOf("fixed-costs")).toEqual(rows);
  });

  test("途中の月からの変更と、名前だけの変更は、やり直しても履歴が変わらない", async () => {
    const body = await createRent();
    const raise = changeBody(body, "2027-04", 1, { amount: 1 });
    const raised = await saved<FixedCost>(
      put("fixed-costs", body.id, raise),
      200,
    );
    expect(await saved(put("fixed-costs", body.id, raise), 200)).toEqual(
      raised,
    );

    const rename = changeBody(body, "2027-01", 2, { name: "部屋代" });
    const renamed = await saved<FixedCost>(
      put("fixed-costs", body.id, rename),
      200,
    );
    expect(months(renamed)).toEqual([
      ["2027-01", 98_000],
      ["2027-04", 1],
    ]);
    expect(await saved(put("fixed-costs", body.id, rename), 200)).toEqual(
      renamed,
    );
    // 名前が違えば、同じ内容ではない。
    await expectError(
      await put("fixed-costs", body.id, { ...rename, name: "家賃" }),
      "version_conflict",
    );
  });

  test("終わりの月のやり直しは成功し、違う月なら409になる", async () => {
    const body = await createRent();
    const end = (endMonth: string | null) =>
      put("fixed-costs", `${body.id}/end`, { endMonth, version: 1 });
    const ended = await saved(end("2027-05"), 200);

    expect(await saved(end("2027-05"), 200)).toEqual(ended);
    await expectError(await end("2027-06"), "version_conflict");
    await expectError(await end(null), "version_conflict");
  });
});

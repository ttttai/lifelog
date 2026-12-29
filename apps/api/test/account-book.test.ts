import { env } from "cloudflare:workers";
import type {
  AccountBookEntry,
  AccountBookResponse,
  Category,
  Group,
  Transaction,
} from "@lifelog/contract";
import {
  accountBookResponseSchema,
  transactionSchema,
} from "@lifelog/contract";
import { beforeEach, expect, test, vi } from "vitest";
import { createD1TransactionRepository } from "../src/modules/account-book/infrastructure/d1-transaction-repository";
import { verifyGroupAccess } from "../src/shared/application/group-access";
import { createD1MembershipLookup } from "../src/shared/infrastructure/d1-group-access";
import { systemClock } from "../src/shared/infrastructure/system-clock";
import { interruptBefore } from "./interrupt-before";
import { send } from "./send";

const USER1 = "lifelog_local_user=user1%40example.com";
const USER2 = "lifelog_local_user=user2%40example.com";

let group: Group;
let me: string;
let food: Category;
let salary: Category;

const createGroup = async (cookie: string) =>
  (
    await send("/api/groups", {
      method: "POST",
      cookie,
      body: { name: "家", displayName: "たろう" },
    })
  ).json<Group>();

/** 相手をグループに入れて、メンバーの番号を返す。 */
const joinPartner = async () => {
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO users(id, email, created_at) VALUES('partner', 'partner@example.com', '2099-01-01T00:00:00.000Z')",
    ),
    env.DB.prepare(
      "INSERT INTO memberships(id, group_id, user_id, display_name, color, created_at) VALUES('partner-member', ?, 'partner', 'はなこ', 'green', '2099-01-01T00:00:00.000Z')",
    ).bind(group.id),
  ]);
  return "partner-member";
};

const createCategory = async (
  change: Partial<Category> = {},
  { cookie = USER1, groupId = group.id } = {},
) => {
  const res = await send(`/api/groups/${groupId}/categories`, {
    method: "POST",
    cookie,
    body: { kind: "expense", name: "食費", color: "orange", ...change },
  });
  expect(res.status).toBe(201);
  return res.json<Category>();
};
const hide = async ({ id }: Category) => {
  const res = await send(
    `/api/groups/${group.id}/categories/${id}/visibility`,
    { method: "PUT", cookie: USER1, body: { hidden: true } },
  );
  expect(res.status).toBe(200);
};

const path = (rest = "", groupId = group.id) =>
  `/api/groups/${groupId}/transactions${rest}`;
const single = (memberId: string) => ({ method: "single", memberId });
const expenseDraft = (change: object = {}) => ({
  id: crypto.randomUUID(),
  kind: "expense",
  amount: 5000,
  date: "2027-01-22",
  categoryId: food.id,
  split: single(me),
  note: null,
  ...change,
});
const incomeDraft = (change: object = {}) => ({
  id: crypto.randomUUID(),
  kind: "income",
  amount: 300_000,
  date: "2027-01-22",
  categoryId: salary.id,
  memberId: me,
  note: null,
  ...change,
});
const post = (body: object, db?: D1Database) =>
  send(path(), { method: "POST", cookie: USER1, body, db });
const create = async (body: object) => {
  const res = await post(body);
  expect(res.status).toBe(201);
  return res.json<Transaction>();
};
const put = (transaction: Transaction, change: object = {}, db?: D1Database) =>
  send(path(`/${transaction.id}`), {
    method: "PUT",
    cookie: USER1,
    body: { ...transaction, ...change },
    db,
  });
const remove = (id: string) =>
  send(path(`/${id}`), { method: "DELETE", cookie: USER1 });
const read = (id: string, db?: D1Database) =>
  send(path(`/${id}`), { cookie: USER1, db });
const list = (query: string, db?: D1Database) =>
  send(`/api/groups/${group.id}/account-book${query}`, { cookie: USER1, db });
const entries = async (db?: D1Database) => {
  const res = await list("?from=2027-01-01&to=2027-01-31", db);
  expect(res.status).toBe(200);
  const body = await res.json<AccountBookResponse>();
  expect(accountBookResponseSchema.parse(body)).toEqual(body);
  return body.entries;
};

type ShareRow = { transaction_id: string; member_id: string; amount: number };
const shareRows = async () =>
  (
    await env.DB.prepare(
      "SELECT transaction_id, member_id, amount FROM transaction_shares ORDER BY transaction_id, amount DESC",
    ).all<ShareRow>()
  ).results;
const count = () =>
  env.DB.prepare("SELECT count(*) AS n FROM transactions").first("n");

const expectRefused = async (
  res: Response,
  ...fields: { path: string; message: string }[]
) => {
  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({
    error: { code: "validation_failed", fields },
  });
};
const categoryRefused = {
  path: "categoryId",
  message: "このカテゴリは使えません。選び直してください",
};
const memberRefused = {
  path: "memberId",
  message: "グループのメンバーを選んでください",
};
const splitRefused = {
  path: "split",
  message: "この分け方は使えません。選び直してください",
};

/** 支出を読む最初の問い合わせの直後に、ほかの操作を割り込ませる。 */
const interruptAfterRead = (run: () => Promise<unknown>) => {
  let done = false;
  const originals = new WeakMap<D1PreparedStatement, D1PreparedStatement>();
  const interrupt = async <T>(result: Promise<T>) => {
    const value = await result;
    if (!done) {
      done = true;
      await run();
    }
    return value;
  };
  const wrap = (statement: D1PreparedStatement): D1PreparedStatement => {
    const wrapped = new Proxy(statement, {
      get(target, key) {
        if (key === "bind") {
          return (...values: unknown[]) => wrap(target.bind(...values));
        }
        const value = Reflect.get(target, key);
        return (...args: unknown[]) => interrupt(value.apply(target, args));
      },
    });
    originals.set(wrapped, statement);
    return wrapped;
  };
  return new Proxy(env.DB, {
    get(target, key) {
      if (key === "prepare") {
        return (sql: string) => {
          const statement = target.prepare(sql);
          return sql.includes('"transactions"') ? wrap(statement) : statement;
        };
      }
      if (key === "batch") {
        return (statements: D1PreparedStatement[]) =>
          interrupt(
            target.batch(statements.map((each) => originals.get(each) ?? each)),
          );
      }
      const value = Reflect.get(target, key);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
};

const repository = () =>
  createD1TransactionRepository(env.DB, {
    clock: systemClock,
  });
const accessOf = async ({ id, myMemberId }: Group) => {
  const user = await env.DB.prepare(
    "SELECT user_id FROM memberships WHERE id = ?",
  )
    .bind(myMemberId)
    .first<{ user_id: string }>();
  return verifyGroupAccess(
    { memberships: createD1MembershipLookup(env.DB) },
    { userId: user?.user_id ?? "", groupId: id },
  );
};

beforeEach(async () => {
  for (const table of [
    "transaction_shares",
    "transactions",
    "events",
    "categories",
    "invitations",
    "memberships",
    "groups",
    "users",
  ]) {
    await env.DB.prepare(`DELETE FROM ${table}`).run();
  }
  group = await createGroup(USER1);
  me = group.myMemberId;
  food = await createCategory();
  salary = await createCategory({
    kind: "income",
    name: "給与",
    color: "green",
  });
});

test("支出と収入を作成して、期間の明細と1件の両方で読める", async () => {
  const partner = await joinPartner();
  const half = expenseDraft({
    amount: 5001,
    split: { method: "half" },
    note: " 夕食 ",
  });
  const income = incomeDraft({ memberId: partner });

  const dinner = await create(half);
  const pay = await create(income);

  const shares = [
    { memberId: me, amount: 2501 },
    { memberId: partner, amount: 2500 },
  ];
  expect(dinner).toEqual({
    ...half,
    note: "夕食",
    id: expect.any(String),
    version: 1,
    category: { name: "食費", color: "orange" },
    shares,
  });
  expect(pay).toEqual({
    ...income,
    id: expect.any(String),
    version: 1,
    category: { name: "給与", color: "green" },
    shares: [],
  });
  for (const created of [dinner, pay]) {
    const res = await read(created.id);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual(created);
    expect(transactionSchema.parse(body)).toEqual(created);
  }
  expect(await entries()).toEqual<AccountBookEntry[]>([
    {
      source: { type: "transaction", id: dinner.id },
      kind: "expense",
      date: "2027-01-22",
      amount: 5001,
      memberId: null,
      category: { id: food.id, name: "食費", color: "orange" },
      splitMethod: "half",
      shares,
      note: "夕食",
    },
    {
      source: { type: "transaction", id: pay.id },
      kind: "income",
      date: "2027-01-22",
      amount: 300_000,
      memberId: partner,
      category: { id: salary.id, name: "給与", color: "green" },
      splitMethod: null,
      shares: [],
      note: null,
    },
  ]);
});

test("負担額は、0円も含めて、保存したときのメンバー全員の分が残る", async () => {
  const partner = await joinPartner();

  for (const [split, amounts] of [
    [single(partner), [0, 5000]],
    [{ method: "custom", shares: [{ memberId: me, amount: 5000 }] }, [5000, 0]],
  ] as const) {
    const created = await create(expenseDraft({ split }));
    expect(created.shares).toEqual([
      { memberId: me, amount: amounts[0] },
      { memberId: partner, amount: amounts[1] },
    ]);
  }
  expect(await shareRows()).toHaveLength(4);
});

test("割り勘で余る1円は、相手が記録しても、グループを作った人の負担になる", async () => {
  const invited = await send(`/api/groups/${group.id}/invitations`, {
    method: "POST",
    cookie: USER1,
    body: {},
  });
  const { token } = await invited.json<{ token: string }>();
  const joined = await send("/api/invitations/accept", {
    method: "POST",
    cookie: USER2,
    body: { token, displayName: "はなこ" },
  });
  const { myMemberId: partner } = await joined.json<Group>();

  const res = await send(path(), {
    method: "POST",
    cookie: USER2,
    body: expenseDraft({ amount: 5001, split: { method: "half" } }),
  });

  expect(res.status).toBe(201);
  expect(await res.json()).toMatchObject({
    shares: [
      { memberId: me, amount: 2501 },
      { memberId: partner, amount: 2500 },
    ],
  });
});

test("明細は、日付、支出と収入、作った順に並び、期間の両端を含む", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    const drafts: [string, object][] = [
      ["2027-01-01T00:00:06.000Z", expenseDraft({ note: "後の支出" })],
      ["2027-01-01T00:00:05.000Z", incomeDraft({ note: "収入" })],
      ["2027-01-01T00:00:04.000Z", expenseDraft({ note: "先の支出" })],
      [
        "2027-01-01T00:00:03.000Z",
        expenseDraft({ note: "最終日", date: "2027-01-31" }),
      ],
      [
        "2027-01-01T00:00:02.000Z",
        incomeDraft({ note: "初日", date: "2027-01-01" }),
      ],
      [
        "2027-01-01T00:00:01.000Z",
        expenseDraft({ note: "前の月", date: "2026-12-31" }),
      ],
      [
        "2027-01-01T00:00:00.000Z",
        expenseDraft({ note: "次の月", date: "2027-02-01" }),
      ],
    ];
    for (const [now, draft] of drafts) {
      vi.setSystemTime(now);
      await create(draft);
    }
  } finally {
    vi.useRealTimers();
  }

  expect((await entries()).map(({ note }) => note)).toEqual([
    "初日",
    "先の支出",
    "後の支出",
    "収入",
    "最終日",
  ]);
});

test("負担額の保存に失敗すると、支出も残らない", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const failing = new Proxy(env.DB, {
    get: (db, key) => {
      if (key !== "prepare") return Reflect.get(db, key).bind(db);
      return (sql: string) =>
        db.prepare(
          sql.startsWith('insert into "transaction_shares"')
            ? "SELECT * FROM missing"
            : sql,
        );
    },
  });

  const res = await post(expenseDraft({ note: "内緒の支出" }), failing);

  expect(res.status).toBe(500);
  expect(await count()).toBe(0);
  expect(log.mock.calls.flat().join(" ")).toContain("missing");
  expect(log.mock.calls.flat().join(" ")).not.toContain("内緒の支出");
  log.mockRestore();
});

test("更新するとversionが上がり、全部の項目と負担額が変わる", async () => {
  const partner = await joinPartner();
  const travel = await createCategory({ name: "旅行", color: "sky" });
  const created = await create(expenseDraft());
  const change = {
    kind: "expense",
    amount: 9000,
    date: "2027-02-03",
    categoryId: travel.id,
    split: {
      method: "custom",
      shares: [
        { memberId: me, amount: 8000 },
        { memberId: partner, amount: 1000 },
      ],
    },
    note: "宿",
  };

  const res = await put(created, change);

  expect(res.status).toBe(200);
  const updated = await res.json<Transaction>();
  expect(updated).toEqual({
    ...change,
    id: created.id,
    version: 2,
    category: { name: "旅行", color: "sky" },
    shares: change.split.shares,
  });
  expect(await (await read(created.id)).json()).toEqual(updated);
  expect(await shareRows()).toHaveLength(2);
});

test("収入を更新しても、負担額はできない", async () => {
  const created = await create(incomeDraft());

  const res = await put(created, { amount: 1 });

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ ...created, amount: 1, version: 2 });
  expect(await shareRows()).toEqual([]);
});

test("同じversionで同時に更新すると、1つだけ成功し、負担額もその内容になる", async () => {
  const partner = await joinPartner();
  const created = await create(expenseDraft());

  const responses = await Promise.all([
    put(created, { amount: 1000, split: { method: "half" } }),
    put(created, { amount: 2000, split: single(partner) }),
  ]);

  expect(responses.map((res) => res.status).sort()).toEqual([200, 409]);
  const winner = responses.find((res) => res.status === 200);
  expect(await (await read(created.id)).json()).toEqual(await winner?.json());
});

test("書き込む直前に相手の更新が入ると409になり、支出も負担額も相手の内容が残る", async () => {
  const partner = await joinPartner();
  const created = await create(expenseDraft());
  let winner: Transaction | undefined;
  const db = interruptBefore('update "transactions"', async () => {
    const res = await put(created, { amount: 1000, split: { method: "half" } });
    winner = await res.json<Transaction>();
  });

  const res = await put(
    created,
    { amount: 2000, split: single(partner), note: "負けた方" },
    db,
  );

  expect(res.status).toBe(409);
  expect(await res.json()).toEqual({ error: { code: "version_conflict" } });
  expect(winner).toMatchObject({ amount: 1000, version: 2 });
  expect(await (await read(created.id)).json()).toEqual(winner);
  expect((await shareRows()).map(({ amount }) => amount)).toEqual([500, 500]);
});

test("書き込む直前に相手が消すと404になり、負担額も残らない", async () => {
  const created = await create(expenseDraft());
  const db = interruptBefore('update "transactions"', () => remove(created.id));

  const res = await put(created, { amount: 2000 }, db);

  expect(res.status).toBe(404);
  expect(await res.json()).toEqual({ error: { code: "not_found" } });
  expect(await count()).toBe(0);
  expect(await shareRows()).toEqual([]);
});

test("支出を消すと、負担額も消える", async () => {
  await joinPartner();
  const created = await create(expenseDraft({ split: { method: "half" } }));
  const kept = await create(expenseDraft({ amount: 1 }));

  expect((await remove(created.id)).status).toBe(204);

  expect((await read(created.id)).status).toBe(404);
  expect((await remove(created.id)).status).toBe(404);
  expect((await put(created)).status).toBe(404);
  expect(await count()).toBe(1);
  expect((await shareRows()).map((row) => row.transaction_id)).toEqual([
    kept.id,
    kept.id,
  ]);
});

test("相手が参加した後も、参加する前の支出の負担額は変わらない", async () => {
  const created = await create(expenseDraft());
  expect(created.shares).toEqual([{ memberId: me, amount: 5000 }]);

  const partner = await joinPartner();

  expect(await (await read(created.id)).json()).toEqual(created);
  expect((await entries())[0]?.shares).toEqual(created.shares);

  // メモだけを変えて保存しても、本人が全額を負担したままになる。
  const res = await put(created, { note: "メモ" });
  expect(await res.json()).toEqual({
    ...created,
    note: "メモ",
    version: 2,
    shares: [
      { memberId: me, amount: 5000 },
      { memberId: partner, amount: 0 },
    ],
  });
});

test("メンバーを読んだ後に相手が参加しても、負担額の合計は支出額と同じになる", async () => {
  const db = interruptBefore('insert into "transactions"', joinPartner);

  const res = await post(expenseDraft(), db);

  expect(res.status).toBe(201);
  const created = await res.json<Transaction>();
  expect(created.shares).toEqual([{ memberId: me, amount: 5000 }]);
});

test("メンバーと負担額は、番号や追加の順ではなく、参加した順に並ぶ", async () => {
  const partner = await joinPartner();
  // 先に追加した本人を、後から参加したことにする。
  await env.DB.prepare(
    "UPDATE memberships SET created_at = '2099-01-02T00:00:00.000Z' WHERE id = ?",
  )
    .bind(me)
    .run();

  expect(await repository().listMemberIds(await accessOf(group))).toEqual([
    partner,
    me,
  ]);
  const created = await create(expenseDraft());
  // 負担額を追加した順は、参加した順と逆にしておく。
  await env.DB.prepare("DELETE FROM transaction_shares").run();
  for (const { memberId, amount } of created.shares.toReversed()) {
    await env.DB.prepare("INSERT INTO transaction_shares VALUES(?, ?, ?, ?)")
      .bind(group.id, created.id, memberId, amount)
      .run();
  }
  expect((await entries())[0]?.shares).toEqual([
    { memberId: partner, amount: 0 },
    { memberId: me, amount: 5000 },
  ]);
});

test("読んでいる間に更新が入っても、支出と負担額は同じときの内容になる", async () => {
  await joinPartner();
  const created = await create(expenseDraft());
  const update = async (version: number, amount: number) => {
    const res = await put(created, {
      version,
      amount,
      split: { method: "half" },
    });
    expect(res.status).toBe(200);
  };

  const one = await read(
    created.id,
    interruptAfterRead(() => update(1, 1000)),
  );
  expect(await one.json()).toEqual(created);
  const [entry] = await entries(interruptAfterRead(() => update(2, 2000)));
  expect(entry?.amount).toBe(1000);
  expect(entry?.shares.map(({ amount }) => amount)).toEqual([500, 500]);
  // どちらの更新も、割り込んでいる。
  expect(await (await read(created.id)).json()).toMatchObject({
    amount: 2000,
    version: 3,
  });
});

test("相手がいなければ、一人だけを受け付ける", async () => {
  const created = await create(expenseDraft());

  for (const split of [
    { method: "half" },
    { method: "custom", shares: [{ memberId: me, amount: 5000 }] },
    single("no-such-member"),
  ]) {
    await expectRefused(await post(expenseDraft({ split })), splitRefused);
    await expectRefused(await put(created, { split }), splitRefused);
  }
  expect(await count()).toBe(1);
  expect(await (await read(created.id)).json()).toEqual(created);
});

test("古いversionの更新は、ほかの項目が正しくなくても409になる", async () => {
  const created = await create(expenseDraft());
  await put(created, { note: "先の変更" });

  const res = await put(created, {
    split: { method: "half" },
    categoryId: "none",
  });

  expect(res.status).toBe(409);
  expect(await (await read(created.id)).json()).toMatchObject({
    note: "先の変更",
    version: 2,
  });
});

test("支出と収入は、後から変えられない", async () => {
  const expense = await create(expenseDraft());
  const income = await create(incomeDraft());
  const refused = {
    path: "kind",
    message: "支出と収入は、後から変えられません",
  };

  await expectRefused(await put(expense, incomeDraft()), refused);
  await expectRefused(await put(income, expenseDraft()), refused);
  expect(await (await read(expense.id)).json()).toEqual(expense);
  expect(await (await read(income.id)).json()).toEqual(income);
});

test("支出に、収入や予定のカテゴリを付けられない", async () => {
  const expense = await create(expenseDraft());
  const income = await create(incomeDraft());
  const event = await createCategory({ kind: "event", name: "旅行" });
  const other = await createGroup(USER2);
  await joinPartner();
  // 断ったときに、負担額だけが入れ替わっていないことも確かめる。
  const change = { amount: 1000, split: { method: "half" } };
  const others = await createCategory({}, { cookie: USER2, groupId: other.id });

  for (const { id: categoryId } of [salary, event, others, { id: "none" }]) {
    await expectRefused(
      await post(expenseDraft({ categoryId })),
      categoryRefused,
    );
    await expectRefused(
      await put(expense, { ...change, categoryId }),
      categoryRefused,
    );
  }
  for (const { id: categoryId } of [food, event]) {
    await expectRefused(
      await post(incomeDraft({ categoryId })),
      categoryRefused,
    );
    await expectRefused(
      await put(income, { amount: 1000, categoryId }),
      categoryRefused,
    );
  }
  expect(await count()).toBe(2);
  expect(await (await read(expense.id)).json()).toEqual(expense);
  expect(await (await read(income.id)).json()).toEqual(income);
});

test("非表示のカテゴリは、もともと付いている記録でだけ保存できる", async () => {
  const created = await create(expenseDraft());
  const travel = await createCategory({ name: "旅行", color: "sky" });
  const other = await create(expenseDraft({ categoryId: travel.id }));
  await hide(food);

  const kept = await put(created, { note: "変更後" });
  expect(kept.status).toBe(200);
  expect(await kept.json()).toMatchObject({
    categoryId: food.id,
    category: { name: "食費", color: "orange" },
    version: 2,
  });
  await expectRefused(await post(expenseDraft()), categoryRefused);
  await expectRefused(
    await put(other, { categoryId: food.id, amount: 1000 }),
    categoryRefused,
  );
  expect(await (await read(other.id)).json()).toEqual(other);
  // 付いたままのカテゴリは、ほかの項目が正しくなくても理由にしない。
  await expectRefused(
    await put(created, { version: 2, split: single("none") }),
    splitRefused,
  );
});

test("ほかのグループのメンバーは、負担する人にも受け取った人にもできない", async () => {
  await joinPartner();
  const created = await create(expenseDraft());
  const income = await create(incomeDraft());

  for (const memberId of ["other-member", "none"]) {
    await env.DB.batch([
      env.DB.prepare(
        "INSERT OR IGNORE INTO groups(id, name, created_at) VALUES('other', 'a', '2027-01-01T00:00:00.000Z')",
      ),
      env.DB.prepare(
        "INSERT OR IGNORE INTO memberships(id, group_id, user_id, display_name, color, created_at) VALUES('other-member', 'other', 'partner', 'a', 'blue', '2027-01-01T00:00:00.000Z')",
      ),
    ]);
    await expectRefused(await post(incomeDraft({ memberId })), memberRefused);
    await expectRefused(await put(income, { memberId }), memberRefused);
    for (const split of [
      single(memberId),
      {
        method: "custom",
        shares: [
          { memberId: me, amount: 4000 },
          { memberId, amount: 1000 },
        ],
      },
    ]) {
      await expectRefused(await post(expenseDraft({ split })), splitRefused);
      await expectRefused(await put(created, { split }), splitRefused);
    }
  }
  await expectRefused(
    await post(expenseDraft({ split: single("none"), categoryId: "none" })),
    categoryRefused,
    splitRefused,
  );
  expect(await count()).toBe(2);
  expect(await (await read(created.id)).json()).toEqual(created);
  expect(await (await read(income.id)).json()).toEqual(income);
});

test("ほかのグループの記録は、読めず、変えられず、消せない", async () => {
  const created = await create(expenseDraft());
  const other = await createGroup(USER2);
  const url = `/${created.id}`;

  // 相手のグループの番号でも、自分のグループの番号でも届かない。
  for (const target of [path(url), path(url, other.id)]) {
    for (const res of [
      await send(target, { cookie: USER2 }),
      await send(target, {
        method: "PUT",
        cookie: USER2,
        body: { ...created, note: "侵入" },
      }),
      await send(target, { method: "DELETE", cookie: USER2 }),
    ]) {
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: { code: "not_found" } });
    }
  }
  const listed = await send(
    `/api/groups/${other.id}/account-book?from=2027-01-01&to=2027-01-31`,
    { cookie: USER2 },
  );
  expect(await listed.json()).toEqual({ entries: [] });
  expect(await (await read(created.id)).json()).toEqual(created);
});

// 変える前にも読んで確かめるので、保存の条件は直接呼んで確かめる。
test("保存の関数は、ほかのグループの記録を変えない", async () => {
  const created = await create(expenseDraft());
  const other = await createGroup(USER2);
  const category = await createCategory(
    {},
    { cookie: USER2, groupId: other.id },
  );
  const memberId = other.myMemberId;

  const updated = await repository().update(
    await accessOf(other),
    created.id,
    created.version,
    {
      kind: "expense",
      amount: 1,
      date: created.date,
      categoryId: category.id,
      split: { method: "single", memberId },
      note: "侵入",
    },
    [{ memberId, amount: 1 }],
  );

  expect(updated).toBeUndefined();
  expect(await (await read(created.id)).json()).toEqual(created);
});

test.each<[string, object, string, string]>([
  ["0円", { amount: 0 }, "amount", "金額は1円以上で入力してください"],
  [
    "1億円",
    { amount: 100_000_000 },
    "amount",
    "金額は99,999,999円以下で入力してください",
  ],
  ["金額なし", { amount: undefined }, "amount", "金額を入力してください"],
  ["小数", { amount: 0.5 }, "amount", "金額を整数で入力してください"],
  [
    "文字列の金額",
    { amount: "5000" },
    "amount",
    "金額を整数で入力してください",
  ],
  [
    "存在しない日付",
    { date: "2027-02-29" },
    "date",
    "日付を正しく入力してください",
  ],
  ["ない種類", { kind: "event" }, "kind", "支出か収入かを選んでください"],
  [
    "ない分け方",
    { split: { method: "none" } },
    "split",
    "負担の分け方を選んでください",
  ],
  [
    "形の違う負担額",
    { split: { method: "custom", shares: [1] } },
    "split",
    "負担額は0円以上の整数で入力してください",
  ],
  [
    "文字列の負担額",
    { split: { method: "custom", shares: [{ memberId: "a", amount: "1" }] } },
    "split",
    "負担額は0円以上の整数で入力してください",
  ],
  [
    "合計の違うカスタム",
    { split: { method: "custom", shares: [{ memberId: "a", amount: 1 }] } },
    "split",
    "負担額の合計を支出の金額と同じにしてください",
  ],
])("%sは、追加でも更新でも断る", async (_, change, field, message) => {
  const created = await create(expenseDraft());

  for (const res of [
    await post(expenseDraft(change)),
    await put(created, change),
  ]) {
    await expectRefused(res, { path: field, message });
  }
  expect(await count()).toBe(1);
  expect(await (await read(created.id)).json()).toEqual(created);
});

test.each([
  ["", ["from", "to"]],
  ["?from=2027-02-29&to=2027-03-01", ["from"]],
  ["?from=2027-01-02&to=2027-01-01", ["to"]],
  ["?from=2027-01-01&to=2027-04-11", ["to"]],
])("期間が正しくなければ断る: %s", async (query, paths) => {
  const res = await list(query);

  expect(res.status).toBe(400);
  const { error } = await res.json<{
    error: { code: string; fields: { path: string }[] };
  }>();
  expect(error.code).toBe("validation_failed");
  expect(error.fields.map((field) => field.path)).toEqual(paths);
});

test("期間は100日まで読める", async () => {
  expect((await list("?from=2027-01-01&to=2027-04-10")).status).toBe(200);
});

test("DBの制約が、別グループのメンバーとカテゴリ、負の負担額を断る", async () => {
  const other = await createGroup(USER2);
  const others = await createCategory({}, { cookie: USER2, groupId: other.id });
  type Row = Record<string, string | number | null>;
  const insert = (table: string, row: Row) =>
    env.DB.prepare(
      `INSERT INTO ${table}(${Object.keys(row)}) VALUES(${Object.keys(row).map(() => "?")})`,
    )
      .bind(...Object.values(row))
      .run();
  const transaction = (change: Row = {}) =>
    insert("transactions", {
      id: "t1",
      group_id: group.id,
      kind: "expense",
      member_id: null,
      category_id: food.id,
      amount: 1000,
      date: "2027-01-22",
      split_method: "single",
      created_at: "2027-01-22T00:00:00.000Z",
      ...change,
    });
  const share = (change: Row = {}) =>
    insert("transaction_shares", {
      group_id: group.id,
      transaction_id: "t1",
      member_id: me,
      amount: 1000,
      ...change,
    });

  const wrongValues: Row[] = [
    { amount: 0 },
    { kind: "event" },
    { split_method: "none" },
    { split_method: null },
    { member_id: me },
    { kind: "income", category_id: salary.id, member_id: me },
    { kind: "income", category_id: salary.id, split_method: null },
  ];
  for (const change of wrongValues) {
    await expect(transaction(change)).rejects.toThrow(
      "CHECK constraint failed",
    );
  }
  const wrongReferences: Row[] = [
    {
      kind: "income",
      category_id: salary.id,
      split_method: null,
      member_id: other.myMemberId,
    },
    { category_id: others.id },
    { category_id: salary.id },
    { group_id: "none" },
  ];
  for (const change of wrongReferences) {
    await expect(transaction(change)).rejects.toThrow(
      "FOREIGN KEY constraint failed",
    );
  }

  await transaction();
  await expect(share({ amount: -1 })).rejects.toThrow(
    "CHECK constraint failed",
  );
  const wrongShares: Row[] = [
    { member_id: other.myMemberId },
    { transaction_id: "none" },
    { group_id: other.id, member_id: other.myMemberId },
  ];
  for (const change of wrongShares) {
    await expect(share(change)).rejects.toThrow(
      "FOREIGN KEY constraint failed",
    );
  }
  await share({ amount: 0 });
  await expect(share()).rejects.toThrow("UNIQUE constraint failed");
});

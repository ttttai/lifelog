import { env } from "cloudflare:workers";
import {
  type AccountBookResponse,
  accountBookResponseSchema,
  type Category,
  type FixedCost,
  type FixedCostsResponse,
  fixedCostSchema,
  fixedCostsResponseSchema,
  type Group,
} from "@lifelog/contract";
import { beforeEach, expect, test, vi } from "vitest";
import { createD1FixedCostRepository } from "../src/modules/account-book/infrastructure/d1-fixed-cost-repository";
import { verifyGroupAccess } from "../src/shared/application/group-access";
import { createD1MembershipLookup } from "../src/shared/infrastructure/d1-group-access";
import { randomIdGenerator } from "../src/shared/infrastructure/random-id-generator";
import { interruptBefore } from "./interrupt-before";
import { send } from "./send";

const USER1 = "lifelog_local_user=user1%40example.com";
const USER2 = "lifelog_local_user=user2%40example.com";
const PARTNER = "partner-member";

let group: Group;
let me: string;
let home: Category;

const createGroup = async (cookie: string) =>
  (
    await send("/api/groups", {
      method: "POST",
      cookie,
      body: { name: "家", displayName: "たろう" },
    })
  ).json<Group>();

const joinPartner = () =>
  env.DB.batch([
    env.DB.prepare(
      "INSERT INTO users(id, email, created_at) VALUES('partner', 'partner@example.com', '2099-01-01T00:00:00.000Z')",
    ),
    env.DB.prepare(
      "INSERT INTO memberships(id, group_id, user_id, display_name, color, created_at) VALUES(?, ?, 'partner', 'はなこ', 'green', '2099-01-01T00:00:00.000Z')",
    ).bind(PARTNER, group.id),
  ]);

const createCategory = async (
  change: Partial<Category> = {},
  { cookie = USER1, groupId = group.id } = {},
) => {
  const res = await send(`/api/groups/${groupId}/categories`, {
    method: "POST",
    cookie,
    body: { kind: "expense", name: "住居", color: "blue", ...change },
  });
  expect(res.status).toBe(201);
  return res.json<Category>();
};
const setHidden = async ({ id }: Category, hidden: boolean) => {
  const res = await send(
    `/api/groups/${group.id}/categories/${id}/visibility`,
    { method: "PUT", cookie: USER1, body: { hidden } },
  );
  expect(res.status).toBe(200);
};

const path = (rest = "", groupId = group.id) =>
  `/api/groups/${groupId}/fixed-costs${rest}`;
const single = (memberId: string) => ({ method: "single", memberId });
const half = { method: "half" };
const content = (change: object = {}) => ({
  name: "家賃",
  amount: 98_000,
  categoryId: home.id,
  memberId: me,
  split: single(me),
  dayOfMonth: 27,
  ...change,
});

const post = (change: object = {}, db?: D1Database) =>
  send(path(), {
    method: "POST",
    cookie: USER1,
    body: {
      id: crypto.randomUUID(),
      ...content(),
      startMonth: "2027-01",
      ...change,
    },
    db,
  });
const put = (
  { id, version }: FixedCost,
  effectiveMonth: string,
  change: object = {},
  db?: D1Database,
) =>
  send(path(`/${id}`), {
    method: "PUT",
    cookie: USER1,
    body: { ...content(), version, effectiveMonth, ...change },
    db,
  });
const end = ({ id, version }: FixedCost, endMonth: unknown, db?: D1Database) =>
  send(path(`/${id}/end`), {
    method: "PUT",
    cookie: USER1,
    body: { version, endMonth },
    db,
  });
const remove = ({ id }: FixedCost) =>
  send(path(`/${id}`), { method: "DELETE", cookie: USER1 });

const saved = async (response: Response | Promise<Response>, status = 200) => {
  const res = await response;
  expect(res.status).toBe(status);
  const body = await res.json<FixedCost>();
  expect(fixedCostSchema.parse(body)).toEqual(body);
  return body;
};
const create = (change: object = {}) => saved(post(change), 201);
const list = async (db?: D1Database) => {
  const res = await send(path(), { cookie: USER1, db });
  expect(res.status).toBe(200);
  const body = await res.json<FixedCostsResponse>();
  expect(fixedCostsResponseSchema.parse(body)).toEqual(body);
  return body.fixedCosts;
};
const entries = async (from: string, to: string, db?: D1Database) => {
  const res = await send(
    `/api/groups/${group.id}/account-book?from=${from}&to=${to}`,
    { cookie: USER1, db },
  );
  expect(res.status).toBe(200);
  const body = await res.json<AccountBookResponse>();
  expect(accountBookResponseSchema.parse(body)).toEqual(body);
  return body.entries;
};
const amounts = ({ revisions }: FixedCost) =>
  revisions.map(({ effectiveMonth, amount }) => [effectiveMonth, amount]);

/** 画面から見えない残りがないことも確かめるため、行をそのまま数える。 */
const rowCounts = async () => {
  const counts = [];
  for (const table of [
    "fixed_costs",
    "fixed_cost_revisions",
    "fixed_cost_shares",
  ]) {
    counts.push(
      await env.DB.prepare(`SELECT count(*) AS n FROM ${table}`).first("n"),
    );
  }
  return counts;
};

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

const refusals = {
  categoryId: "このカテゴリは使えません。選び直してください",
  memberId: "グループのメンバーを選んでください",
  split: "この分け方は使えません。選び直してください",
};
const expectRefused = async (
  res: Response,
  fields: Partial<Record<string, string>>,
) => {
  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({
    error: {
      code: "validation_failed",
      fields: Object.entries(fields).map(([field, message]) => ({
        path: field,
        message,
      })),
    },
  });
};
const expectError = async (res: Response, status: number, code: string) => {
  expect(res.status).toBe(status);
  expect(await res.json()).toEqual({ error: { code } });
};

beforeEach(async () => {
  for (const table of [
    "fixed_costs",
    "transactions",
    "categories",
    "memberships",
    "groups",
    "users",
  ]) {
    await env.DB.prepare(`DELETE FROM ${table}`).run();
  }
  group = await createGroup(USER1);
  me = group.myMemberId;
  home = await createCategory();
});

test("固定費を作成して、一覧と期間の明細の両方で読める", async () => {
  await joinPartner();

  const rent = await create({
    name: " 家賃　",
    amount: 98_001,
    split: half,
    dayOfMonth: 31,
  });

  const category = { id: home.id, name: "住居", color: "blue" };
  const shares = [
    { memberId: me, amount: 49_001 },
    { memberId: PARTNER, amount: 49_000 },
  ];
  expect(rent).toEqual({
    id: expect.any(String),
    name: "家賃",
    endMonth: null,
    version: 1,
    revisions: [
      {
        effectiveMonth: "2027-01",
        amount: 98_001,
        category,
        memberId: me,
        split: half,
        shares,
        dayOfMonth: 31,
      },
    ],
  });
  expect(await list()).toEqual([rent]);
  const entry = {
    source: { type: "fixedCost", id: rent.id, name: "家賃" },
    kind: "expense",
    amount: 98_001,
    memberId: me,
    category,
    splitMethod: "half",
    shares,
    note: null,
  };
  expect(await entries("2026-12-01", "2027-02-28")).toEqual([
    { ...entry, date: "2027-01-31" },
    { ...entry, date: "2027-02-28" },
  ]);
});

test("同じ日の明細は、固定費、支出、収入の順に並ぶ", async () => {
  const salary = await createCategory({ kind: "income", name: "給与" });
  const transaction = async (kind: string, date: string, note: string) => {
    const res = await send(`/api/groups/${group.id}/transactions`, {
      method: "POST",
      cookie: USER1,
      body: {
        id: crypto.randomUUID(),
        kind,
        amount: 1,
        date,
        categoryId: kind === "income" ? salary.id : home.id,
        memberId: me,
        split: kind === "income" ? undefined : single(me),
        note,
      },
    });
    expect(res.status).toBe(201);
  };
  await transaction("income", "2027-01-27", "収入");
  await transaction("income", "2027-01-26", "前の日の収入");
  await transaction("expense", "2027-01-27", "支出");
  await transaction("expense", "2027-01-28", "次の日の支出");
  await create({ name: "b" });
  await create({ name: "a" });
  await create({ name: "c", dayOfMonth: 28 });

  expect(
    (await entries("2027-01-01", "2027-01-31")).map(({ source, note }) =>
      source.type === "fixedCost" ? source.name : note,
    ),
  ).toEqual(["前の日の収入", "a", "b", "支出", "収入", "c", "次の日の支出"]);
  expect((await list()).map(({ name }) => name)).toEqual(["a", "b", "c"]);
});

test("家賃を4月から上げても、3月までは変わらない", async () => {
  const rent = await create();
  const before = await entries("2027-01-01", "2027-03-31");

  const updated = await saved(put(rent, "2027-04", { amount: 100_000 }));

  expect(updated).toEqual({
    ...rent,
    version: 2,
    revisions: [
      ...rent.revisions,
      {
        ...rent.revisions[0],
        effectiveMonth: "2027-04",
        amount: 100_000,
        shares: [{ memberId: me, amount: 100_000 }],
      },
    ],
  });
  expect(await list()).toEqual([updated]);
  expect(await entries("2027-01-01", "2027-03-31")).toEqual(before);
  expect(
    (await entries("2027-03-01", "2027-05-31")).map(({ date, amount }) => [
      date,
      amount,
    ]),
  ).toEqual([
    ["2027-03-27", 98_000],
    ["2027-04-27", 100_000],
    ["2027-05-27", 100_000],
  ]);
});

test("途中の月から変えると、後の変更は消え、前の変更は残る", async () => {
  let rent = await create();
  rent = await saved(put(rent, "2027-04", { amount: 4 }));
  rent = await saved(put(rent, "2027-07", { amount: 7 }));

  rent = await saved(put(rent, "2027-03", { amount: 3 }));

  expect(amounts(rent)).toEqual([
    ["2027-01", 98_000],
    ["2027-03", 3],
  ]);
  expect(await rowCounts()).toEqual([1, 2, 2]);
});

test("変更のある月から変えると、その変更を入れ替える", async () => {
  const food = await createCategory({ name: "食費", color: "green" });
  await joinPartner();
  let rent = await create();
  rent = await saved(put(rent, "2027-04", { amount: 4 }));

  rent = await saved(
    put(rent, "2027-04", {
      name: "新しい家賃",
      amount: 1000,
      categoryId: food.id,
      memberId: PARTNER,
      split: {
        method: "custom",
        shares: [
          { memberId: me, amount: 300 },
          { memberId: PARTNER, amount: 700 },
        ],
      },
      dayOfMonth: 1,
    }),
  );

  expect(rent).toMatchObject({ name: "新しい家賃", version: 3 });
  expect(amounts(rent)[0]).toEqual(["2027-01", 98_000]);
  const shares = [
    { memberId: me, amount: 300 },
    { memberId: PARTNER, amount: 700 },
  ];
  expect(rent.revisions.slice(1)).toEqual([
    {
      effectiveMonth: "2027-04",
      amount: 1000,
      category: { id: food.id, name: "食費", color: "green" },
      memberId: PARTNER,
      split: { method: "custom", shares },
      shares,
      dayOfMonth: 1,
    },
  ]);
  expect(await rowCounts()).toEqual([1, 2, 4]);
});

test("始まる月から変えると、すべての月が変わる", async () => {
  let rent = await create();
  rent = await saved(put(rent, "2027-04", { amount: 4 }));

  rent = await saved(put(rent, "2027-01", { amount: 1 }));

  expect(amounts(rent)).toEqual([["2027-01", 1]]);
});

test("名前だけを変えると、すべての月の名前が変わり、履歴と過去の負担額は変わらない", async () => {
  const rent = await create();
  await joinPartner();

  const renamed = await saved(put(rent, "2027-05", { name: "駐車場" }));

  expect(renamed).toEqual({ ...rent, name: "駐車場", version: 2 });
  expect(await list()).toEqual([renamed]);
  expect(
    (await entries("2027-01-01", "2027-01-31")).map(({ source }) => source),
  ).toEqual([{ type: "fixedCost", id: rent.id, name: "駐車場" }]);
});

test("名前だけを変えても、後の変更は消えず、どの月の金額も変わらない", async () => {
  let rent = await create();
  rent = await saved(put(rent, "2027-04", { amount: 100_000 }));
  const { revisions } = rent;
  const monthly = async () =>
    (await entries("2027-01-01", "2027-04-10"))
      .concat(await entries("2027-04-11", "2027-06-30"))
      .map(({ date, amount }) => [date, amount]);
  const before = await monthly();

  rent = await saved(put(rent, "2027-01", { name: "新しい家賃" }));
  expect(rent).toMatchObject({ name: "新しい家賃", version: 3, revisions });
  expect(await monthly()).toEqual(before);

  // 終わった後に名前を変え、終わりを取り消しても、4月からの金額が残る。
  rent = await saved(end(rent, "2027-03"));
  rent = await saved(put(rent, "2027-03", { name: "前の家賃" }));
  expect(rent).toMatchObject({ name: "前の家賃", revisions });
  rent = await saved(end(rent, null));
  expect(rent.revisions).toEqual(revisions);
  expect(await monthly()).toEqual(before);
});

test("固定費の一覧と明細は、絵文字や全角の名前でも同じ順に並ぶ", async () => {
  // UTF-8のバイトとUTF-16の単位では、この2つの順が逆になる。
  for (const name of ["🏠", "Ａ", "a"]) await create({ name });

  const names = (await list()).map(({ name }) => name);

  expect(names).toEqual(["a", "Ａ", "🏠"]);
  expect(
    (await entries("2027-01-01", "2027-01-31")).map(
      ({ source }) => source.type === "fixedCost" && source.name,
    ),
  ).toEqual(names);
});

test("相手が参加した後に変えても、前の変更の負担額は変わらない", async () => {
  const rent = await create();
  await joinPartner();

  const updated = await saved(put(rent, "2027-04", { amount: 100_000 }));

  expect(updated.revisions.map(({ shares }) => shares)).toEqual([
    [{ memberId: me, amount: 98_000 }],
    [
      { memberId: me, amount: 100_000 },
      { memberId: PARTNER, amount: 0 },
    ],
  ]);
});

test("負担額は、番号や追加の順ではなく、参加した順に並ぶ", async () => {
  await joinPartner();
  await env.DB.prepare(
    "UPDATE memberships SET created_at = '2099-01-02T00:00:00.000Z' WHERE id = ?",
  )
    .bind(me)
    .run();
  await create();
  // 負担額を追加した順は、参加した順と逆にしておく。
  const { results } = await env.DB.prepare(
    "SELECT * FROM fixed_cost_shares ORDER BY rowid DESC",
  ).all<Record<string, string | number>>();
  await env.DB.prepare("DELETE FROM fixed_cost_shares").run();
  for (const row of results) {
    await env.DB.prepare("INSERT INTO fixed_cost_shares VALUES(?, ?, ?, ?)")
      .bind(row.group_id, row.revision_id, row.member_id, row.amount)
      .run();
  }

  expect((await list())[0]?.revisions[0]?.shares).toEqual([
    { memberId: PARTNER, amount: 0 },
    { memberId: me, amount: 98_000 },
  ]);
});

test("終わる月を決めると、その月より後に出なくなり、取り消すと元に戻る", async () => {
  let rent = await create();
  rent = await saved(put(rent, "2027-04", { amount: 4 }));
  const dates = async () =>
    (await entries("2027-01-01", "2027-04-10")).map(({ date }) => date);
  const { revisions } = rent;

  rent = await saved(end(rent, "2027-02"));
  expect(rent).toMatchObject({ endMonth: "2027-02", version: 3, revisions });
  expect(await dates()).toEqual(["2027-01-27", "2027-02-27"]);

  rent = await saved(end(rent, null));
  expect(rent).toMatchObject({ endMonth: null, version: 4, revisions });
  expect(await dates()).toEqual(["2027-01-27", "2027-02-27", "2027-03-27"]);

  // 始まる月だけの固定費にもできる。
  rent = await saved(end(rent, "2027-01"));
  expect(await dates()).toEqual(["2027-01-27"]);
  await expectRefused(await end(rent, "2026-12"), {
    endMonth: "終わる月は、始まる月以降にしてください",
  });
  expect(await list()).toEqual([rent]);
});

test("始まる月より前と、終わる月より後からは変えられない", async () => {
  let rent = await create();
  rent = await saved(end(rent, "2027-05"));
  const change = { name: "変更", amount: 1 };

  await expectRefused(await put(rent, "2026-12", change), {
    effectiveMonth: "始まる月より前からは変えられません",
  });
  await expectRefused(await put(rent, "2027-06", change), {
    effectiveMonth: "終わる月より後からは変えられません",
  });
  expect(await list()).toEqual([rent]);

  rent = await saved(put(rent, "2027-05", change));
  expect(amounts(rent)).toEqual([
    ["2027-01", 98_000],
    ["2027-05", 1],
  ]);
  expect(rent.endMonth).toBe("2027-05");
});

test("固定費を消すと、履歴と負担額も消える", async () => {
  const kept = await create({ name: "通信" });
  const rent = await create();
  await saved(put(rent, "2027-04", { amount: 4 }));

  expect((await remove(rent)).status).toBe(204);

  expect(await list()).toEqual([kept]);
  expect(await rowCounts()).toEqual([1, 1, 1]);
  await expectError(await remove(rent), 404, "not_found");
  await expectError(await put(rent, "2027-04"), 404, "not_found");
  await expectError(await end(rent, null), 404, "not_found");
});

test("同じversionで同時に変えると、1つだけ成功し、全体がその内容になる", async () => {
  await joinPartner();
  const rent = await create();

  const responses = await Promise.all([
    put(rent, "2027-03", { name: "先", amount: 3, split: half }),
    put(rent, "2027-04", { name: "後", amount: 4, split: single(PARTNER) }),
    end(rent, "2027-06"),
  ]);

  expect(responses.map((res) => res.status).sort()).toEqual([200, 409, 409]);
  const winner = responses.find((res) => res.status === 200);
  expect(await list()).toEqual([await winner?.json()]);
});

test.each<
  [string, (rent: FixedCost, db: D1Database) => Response | Promise<Response>]
>([
  [
    "内容の変更",
    (rent, db) =>
      put(rent, "2027-02", { name: "負けた方", amount: 2, split: half }, db),
  ],
  [
    "名前だけの変更",
    (rent, db) => put(rent, "2027-01", { name: "負けた方" }, db),
  ],
  ["終了", (rent, db) => end(rent, "2027-02", db)],
])(
  "書き込む直前に相手の変更が入ると409になり、相手の内容だけが残る: %s",
  async (_, lose) => {
    await joinPartner();
    const rent = await create();
    let winner: FixedCost | undefined;

    const res = await lose(
      rent,
      interruptBefore('update "fixed_costs"', async () => {
        winner = await saved(
          put(rent, "2027-03", {
            name: "先",
            amount: 3,
            split: single(PARTNER),
          }),
        );
      }),
    );

    await expectError(res, 409, "version_conflict");
    expect(winner && amounts(winner)).toEqual([
      ["2027-01", 98_000],
      ["2027-03", 3],
    ]);
    expect(await list()).toEqual([winner]);
    expect(await rowCounts()).toEqual([1, 2, 4]);
  },
);

test("書き込む直前に相手が消すと404になり、何も残らない", async () => {
  const rent = await create();

  const res = await put(
    rent,
    "2027-02",
    { amount: 2 },
    interruptBefore('update "fixed_costs"', () => remove(rent)),
  );

  await expectError(res, 404, "not_found");
  expect(await rowCounts()).toEqual([0, 0, 0]);
});

test("古いversionの変更と終了は、ほかの項目が正しくなくても409になる", async () => {
  const rent = await create();
  const current = await saved(put(rent, "2027-04", { amount: 4 }));

  const change = { name: "古い", split: half, categoryId: "none" };
  await expectError(
    await put(rent, "2020-01", change),
    409,
    "version_conflict",
  );
  await expectError(await end(rent, "2020-01"), 409, "version_conflict");
  expect(await list()).toEqual([current]);
});

test("途中で失敗すると、作るときも変えるときも何も変わらない", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const rent = await create();
  const failAt = (start: string) =>
    new Proxy(env.DB, {
      get: (db, key) => {
        if (key !== "prepare") return Reflect.get(db, key).bind(db);
        return (sql: string) =>
          db.prepare(sql.startsWith(start) ? "SELECT * FROM missing" : sql);
      },
    });
  const change = { name: "内緒の固定費", amount: 1 };

  for (const res of [
    await post(change, failAt('insert into "fixed_cost_shares"')),
    await put(
      rent,
      "2027-01",
      change,
      failAt('insert into "fixed_cost_shares"'),
    ),
    await put(rent, "2027-01", change, failAt('update "fixed_costs"')),
  ]) {
    expect(res.status).toBe(500);
  }

  expect(await list()).toEqual([rent]);
  expect(await rowCounts()).toEqual([1, 1, 1]);
  expect(log.mock.calls.flat().join(" ")).toContain("missing");
  expect(log.mock.calls.flat().join(" ")).not.toContain("内緒の固定費");
  log.mockRestore();
});

test("使えないカテゴリ、メンバー、分け方を断り、保存した内容は変わらない", async () => {
  const salary = await createCategory({ kind: "income", name: "給与" });
  const event = await createCategory({ kind: "event", name: "旅行" });
  const other = await createGroup(USER2);
  const others = await createCategory({}, { cookie: USER2, groupId: other.id });
  await joinPartner();
  let rent = await create();
  rent = await saved(put(rent, "2027-04", { amount: 4 }));
  // 断ったときに、名前や履歴だけが変わっていないことも確かめる。
  const change = { name: "変更", amount: 1000, split: half };
  const refuse = async (
    wrong: object,
    fields: Partial<Record<string, string>>,
  ) => {
    await expectRefused(await post({ ...change, ...wrong }), fields);
    for (const month of ["2027-01", "2027-02", "2027-04"]) {
      await expectRefused(
        await put(rent, month, { ...change, ...wrong }),
        fields,
      );
    }
  };

  for (const { id } of [salary, event, others, { id: "none" }]) {
    await refuse({ categoryId: id }, { categoryId: refusals.categoryId });
  }
  for (const memberId of [other.myMemberId, "none"]) {
    await refuse({ memberId }, { memberId: refusals.memberId });
    await refuse({ split: single(memberId) }, { split: refusals.split });
    await refuse(
      { split: { method: "custom", shares: [{ memberId, amount: 1000 }] } },
      { split: refusals.split },
    );
  }
  await refuse(
    { categoryId: "none", split: single("none") },
    { categoryId: refusals.categoryId, split: refusals.split },
  );

  expect(await list()).toEqual([rent]);
  expect(await rowCounts()).toEqual([1, 2, 4]);
});

test("相手がいなければ、一人だけを受け付ける", async () => {
  const rent = await create();

  for (const split of [
    half,
    { method: "custom", shares: [{ memberId: me, amount: 98_000 }] },
  ]) {
    await expectRefused(await post({ split }), { split: refusals.split });
    await expectRefused(await put(rent, "2027-04", { split }), {
      split: refusals.split,
    });
  }
  expect(await list()).toEqual([rent]);
});

// 払う人は、負担額を計算するときにも確かめるので、保存の条件は直接呼んで確かめる。
test("保存の関数は、メンバーでない人が払う内容を断り、何も変えない", async () => {
  const rent = await create();
  const access = await accessOf(group);
  const repository = createD1FixedCostRepository(env.DB, {
    ids: randomIdGenerator,
  });
  const revision = {
    effectiveMonth: "2027-01",
    amount: 1,
    categoryId: home.id,
    memberId: "none",
    splitMethod: "single" as const,
    shares: [{ memberId: me, amount: 1 }],
    dayOfMonth: 1,
  };

  expect(
    await repository.create(access, "new", { name: "変更", revision }),
  ).toBeUndefined();
  expect(
    await repository.update(access, rent.id, rent.version, {
      name: "変更",
      revision,
      keepsCategory: true,
    }),
  ).toBeUndefined();
  expect(await list()).toEqual([rent]);
  expect(await rowCounts()).toEqual([1, 1, 1]);
});

test("非表示のカテゴリは、選んだ月の内容に付いていたときだけ保存できる", async () => {
  const other = await createCategory({ name: "その他", color: "slate" });
  let rent = await create();
  rent = await saved(put(rent, "2027-04", { categoryId: other.id }));
  await setHidden(home, true);

  // 4月からの内容には、もう付いていない。
  for (const month of ["2027-04", "2027-05"]) {
    await expectRefused(await put(rent, month, { name: "変更", amount: 1 }), {
      categoryId: refusals.categoryId,
    });
  }
  await expectRefused(await post(), { categoryId: refusals.categoryId });
  expect(await list()).toEqual([rent]);

  // 3月の内容には付いているので、ほかの項目だけを理由にする。
  await expectRefused(await put(rent, "2027-03", { memberId: "none" }), {
    memberId: refusals.memberId,
  });
  for (const month of ["2027-03", "2027-01"]) {
    rent = await saved(put(rent, month, { amount: 3 }));
    expect(rent.revisions.at(-1)).toMatchObject({
      effectiveMonth: month,
      amount: 3,
      category: { id: home.id, name: "住居", color: "blue" },
    });
  }
});

test("保存する直前にカテゴリが非表示になると、断って何も変えない", async () => {
  const other = await createCategory({ name: "その他", color: "slate" });
  const rent = await create();
  const change = { name: "変更", amount: 1, categoryId: other.id };

  await expectRefused(
    await put(
      rent,
      "2027-01",
      change,
      interruptBefore('update "fixed_costs"', () => setHidden(other, true)),
    ),
    { categoryId: refusals.categoryId },
  );
  await setHidden(other, false);
  await expectRefused(
    await post(
      change,
      interruptBefore('insert into "fixed_costs"', () =>
        setHidden(other, true),
      ),
    ),
    { categoryId: refusals.categoryId },
  );

  expect(await list()).toEqual([rent]);
  expect(await rowCounts()).toEqual([1, 1, 1]);
});

test("ほかのグループの固定費は、読めず、変えられず、消せない", async () => {
  const rent = await create();
  const other = await createGroup(USER2);
  const url = `/${rent.id}`;
  const body = { ...content(), version: 1, effectiveMonth: "2027-01" };

  // 相手のグループの番号でも、自分のグループの番号でも届かない。
  for (const groupId of [group.id, other.id]) {
    const own = groupId === other.id ? other.myMemberId : me;
    for (const res of [
      await send(path(url, groupId), {
        method: "PUT",
        cookie: USER2,
        body: { ...body, memberId: own, split: single(own) },
      }),
      await send(path(`${url}/end`, groupId), {
        method: "PUT",
        cookie: USER2,
        body: { version: 1, endMonth: "2027-01" },
      }),
      await send(path(url, groupId), { method: "DELETE", cookie: USER2 }),
    ]) {
      await expectError(res, 404, "not_found");
    }
  }
  await expectError(await send(path(), { cookie: USER2 }), 404, "not_found");
  const listed = await send(path("", other.id), { cookie: USER2 });
  expect(await listed.json()).toEqual({ fixedCosts: [] });
  const book = await send(
    `/api/groups/${other.id}/account-book?from=2027-01-01&to=2027-01-31`,
    { cookie: USER2 },
  );
  expect(await book.json()).toEqual({ entries: [] });
  expect(await list()).toEqual([rent]);
});

// 変える前にも読んで確かめるので、保存の条件は直接呼んで確かめる。
test("保存の関数は、ほかのグループの固定費を変えず、終わらせない", async () => {
  const rent = await create();
  const access = await accessOf(await createGroup(USER2));
  const repository = createD1FixedCostRepository(env.DB, {
    ids: randomIdGenerator,
  });

  await repository.update(access, rent.id, rent.version, {
    name: "侵入",
    revision: null,
    keepsCategory: true,
  });
  await repository.setEndMonth(access, rent.id, rent.version, "2027-02");

  expect(await list()).toEqual([rent]);
});

test("固定費が増えても、読む問い合わせの数は変わらず、1回で読む", async () => {
  const statementsOf = async (read: (db: D1Database) => Promise<unknown>) => {
    const prepared: string[] = [];
    let batches = 0;
    const db = new Proxy(env.DB, {
      get(target, key) {
        if (key === "prepare") {
          return (sql: string) => {
            if (sql.includes('"fixed_cost')) prepared.push(sql);
            return target.prepare(sql);
          };
        }
        if (key === "batch") batches += 1;
        const value = Reflect.get(target, key);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    await read(db);
    return { statements: prepared.length, batches };
  };
  const readBoth = async () => [
    await statementsOf(list),
    await statementsOf((db) => entries("2027-01-01", "2027-04-10", db)),
  ];
  await create();
  const before = await readBoth();

  for (let index = 0; index < 5; index += 1) {
    const cost = await create({ name: `固定費${index}` });
    await saved(put(cost, "2027-03", { amount: 1 }));
  }

  expect(await list()).toHaveLength(6);
  expect(await readBoth()).toEqual(before);
  // 明細では、支出と収入を読むbatchが1つ加わる。
  expect(before).toEqual([
    { statements: 3, batches: 1 },
    { statements: 3, batches: 2 },
  ]);
});

test.each<[string, object, string, string]>([
  ["空の名前", { name: " " }, "name", "固定費の名前を入力してください"],
  [
    "101文字の名前",
    { name: "あ".repeat(101) },
    "name",
    "固定費の名前は100文字以内で入力してください",
  ],
  ["数の名前", { name: 1 }, "name", "固定費の名前を入力してください"],
  ["0円", { amount: 0 }, "amount", "金額は1円以上で入力してください"],
  [
    "1億円",
    { amount: 100_000_000 },
    "amount",
    "金額は99,999,999円以下で入力してください",
  ],
  [
    "32日",
    { dayOfMonth: 32 },
    "dayOfMonth",
    "毎月の日付は1日から31日までで指定してください",
  ],
  [
    "文字列の日",
    { dayOfMonth: "1" },
    "dayOfMonth",
    "毎月の日付は1日から31日までで指定してください",
  ],
  [
    "ない分け方",
    { split: { method: "none" } },
    "split",
    "負担の分け方を選んでください",
  ],
  [
    "合計の違うカスタム",
    { split: { method: "custom", shares: [{ memberId: "a", amount: 1 }] } },
    "split",
    "負担額の合計を支出の金額と同じにしてください",
  ],
  [
    "文字列でないカテゴリ",
    { categoryId: null },
    "categoryId",
    "カテゴリを選んでください",
  ],
])("%sは、追加でも変更でも断る", async (_, change, field, message) => {
  const rent = await create();

  await expectRefused(await post(change), { [field]: message });
  await expectRefused(await put(rent, "2027-01", change), { [field]: message });
  expect(await list()).toEqual([rent]);
});

test.each(["1999-12", "2100-01", "2027-13", 202_701, undefined])(
  "使えない月は、始まる月、変える月、終わる月のどれでも断る: %s",
  async (month) => {
    const rent = await create();
    const message = "月を正しく指定してください";

    await expectRefused(await post({ startMonth: month }), {
      startMonth: message,
    });
    await expectRefused(await put(rent, "", { effectiveMonth: month }), {
      effectiveMonth: message,
    });
    await expectRefused(await end(rent, month), { endMonth: message });
    expect(await list()).toEqual([rent]);
  },
);

test("DBの制約が、別グループの参照、正しくない値、同じ月の2つの変更を断る", async () => {
  const other = await createGroup(USER2);
  const others = await createCategory({}, { cookie: USER2, groupId: other.id });
  const salary = await createCategory({ kind: "income", name: "給与" });
  type Row = Record<string, string | number | null>;
  const insert = (table: string, row: Row) =>
    env.DB.prepare(
      `INSERT INTO ${table}(${Object.keys(row)}) VALUES(${Object.keys(row).map(() => "?")})`,
    )
      .bind(...Object.values(row))
      .run();
  const revision = (change: Row = {}) =>
    insert("fixed_cost_revisions", {
      id: "r1",
      group_id: group.id,
      fixed_cost_id: "f1",
      effective_month: "2027-01",
      amount: 1000,
      category_id: home.id,
      member_id: me,
      split_method: "single",
      day_of_month: 27,
      ...change,
    });
  const share = (change: Row = {}) =>
    insert("fixed_cost_shares", {
      group_id: group.id,
      revision_id: "r1",
      member_id: me,
      amount: 1000,
      ...change,
    });
  const rejects = async (
    run: (change: Row) => Promise<unknown>,
    changes: Row[],
    message: string,
  ) => {
    for (const change of changes) {
      await expect(run(change), JSON.stringify(change)).rejects.toThrow(
        message,
      );
    }
  };

  await rejects(
    (change) => insert("fixed_costs", { id: "f1", name: "家賃", ...change }),
    [{ group_id: "none" }],
    "FOREIGN KEY constraint failed",
  );
  await insert("fixed_costs", { id: "f1", group_id: group.id, name: "家賃" });
  await rejects(
    revision,
    [
      { amount: 0 },
      { day_of_month: 0 },
      { day_of_month: 32 },
      { split_method: "none" },
      { category_kind: "income", category_id: salary.id },
    ],
    "CHECK constraint failed",
  );
  await rejects(
    revision,
    [
      { member_id: other.myMemberId },
      { category_id: others.id },
      { category_id: salary.id },
      { fixed_cost_id: "none" },
      {
        group_id: other.id,
        member_id: other.myMemberId,
        category_id: others.id,
      },
    ],
    "FOREIGN KEY constraint failed",
  );
  await revision();
  await rejects(revision, [{ id: "r2" }], "UNIQUE constraint failed");
  await rejects(share, [{ amount: -1 }], "CHECK constraint failed");
  await rejects(
    share,
    [
      { member_id: other.myMemberId },
      { revision_id: "none" },
      { group_id: other.id, member_id: other.myMemberId },
    ],
    "FOREIGN KEY constraint failed",
  );
  await share({ amount: 0 });
  await rejects(share, [{}], "UNIQUE constraint failed");
});

import { env } from "cloudflare:workers";
import type {
  AssetAccount,
  AssetBalance,
  AssetsResponse,
  Group,
} from "@lifelog/contract";
import { beforeEach, expect, test } from "vitest";
import { send } from "./send";

const USER1 = "lifelog_local_user=user1%40example.com";
const USER2 = "lifelog_local_user=user2%40example.com";

let group: Group;
let memberId: string;

const createGroup = async (cookie: string) =>
  (
    await send("/api/groups", {
      method: "POST",
      cookie,
      body: { name: "家", displayName: "たろう" },
    })
  ).json<Group>();
const call = (method: string, rest: string, body?: object, cookie = USER1) =>
  send(`/api/groups/${group.id}/${rest}`, { method, cookie, body });
const draft = (change: object = {}) => ({
  name: "A銀行",
  kind: "bank",
  memberId,
  ...change,
});
const create = async (change: object = {}) => {
  const res = await call("POST", "asset-accounts", draft(change));
  expect(res.status).toBe(201);
  return res.json<AssetAccount>();
};
const save = (month: string, balances: AssetBalance[]) =>
  call("PUT", `asset-records/${month}`, { balances });
const saved = async (month: string, balances: AssetBalance[]) =>
  expect((await save(month, balances)).status).toBe(200);
const assets = async () => {
  const res = await call("GET", "assets");
  expect(res.status).toBe(200);
  return res.json<AssetsResponse>();
};
const expectNotMember = async (res: Response) => {
  expect(res.status).toBe(400);
  expect(await res.json()).toMatchObject({
    error: { code: "validation_failed", fields: [{ path: "memberId" }] },
  });
};

beforeEach(async () => {
  for (const table of [
    "asset_balances",
    "asset_accounts",
    "categories",
    "memberships",
    "groups",
    "users",
  ]) {
    await env.DB.prepare(`DELETE FROM ${table}`).run();
  }
  group = await createGroup(USER1);
  memberId = group.myMemberId;
});

test("何もなければ、口座も記録も空", async () => {
  expect(await assets()).toEqual({ accounts: [], records: [] });
});

test("口座は種類と作った順、記録は月の順に並ぶ", async () => {
  const cash = await create({ name: "現金", kind: "cash", memberId: null });
  const first = await create({ name: "　Z銀行 " });
  const second = await create();
  await saved("2026-12", [{ accountId: cash.id, amount: 0 }]);
  await saved("2026-11", [
    { accountId: first.id, amount: 9_999_999_999 },
    { accountId: second.id, amount: 200 },
  ]);

  const { accounts, records } = await assets();
  expect(first).toEqual({
    id: first.id,
    name: "Z銀行",
    kind: "bank",
    memberId,
  });
  // 同じ時刻に作った口座は番号の順になるので、同じ種類の中は順番を問わない。
  expect(accounts.slice(0, 2)).toEqual(expect.arrayContaining([first, second]));
  expect(accounts[2]).toEqual(cash);
  expect(records.map(({ month }) => month)).toEqual(["2026-11", "2026-12"]);
  expect(records[1]?.balances).toEqual([{ accountId: cash.id, amount: 0 }]);
});

test("記録は、送った口座の金額だけを置き換える", async () => {
  const a = await create();
  const b = await create({ name: "B証券", kind: "securities" });
  await saved("2026-12", [
    { accountId: a.id, amount: 100 },
    { accountId: b.id, amount: 200 },
  ]);
  await saved("2026-12", [{ accountId: a.id, amount: 150 }]);

  const [record] = (await assets()).records;
  expect(record?.balances).toHaveLength(2);
  expect(record?.balances).toEqual(
    expect.arrayContaining([
      { accountId: a.id, amount: 150 },
      { accountId: b.id, amount: 200 },
    ]),
  );
});

test("口座が100を超えても、1度に保存できる", async () => {
  const balances: AssetBalance[] = [];
  for (let i = 0; i < 101; i++) {
    balances.push({
      accountId: (await create({ name: `口座${i}` })).id,
      amount: i,
    });
  }
  await saved("2026-12", balances);
  expect((await assets()).records[0]?.balances).toHaveLength(101);
});

test("グループにない口座があれば、1つも保存しない", async () => {
  const mine = await create();
  const home = group;
  group = await createGroup(USER2);
  const res = await call(
    "POST",
    "asset-accounts",
    draft({ memberId: null }),
    USER2,
  );
  const other = await res.json<AssetAccount>();
  const balances = [{ accountId: other.id, amount: 700 }];
  const others = "asset-records/2026-12";
  expect((await call("PUT", others, { balances }, USER2)).status).toBe(200);
  const otherGroup = group;
  group = home;

  for (const accountId of [other.id, "missing"]) {
    const conflict = await save("2026-12", [
      { accountId: mine.id, amount: 100 },
      { accountId, amount: 100 },
    ]);
    expect(conflict.status).toBe(409);
  }
  // 別のグループの口座と記録は、読んだ結果にも入らない。
  expect(await assets()).toEqual({ accounts: [mine], records: [] });

  // 別のグループの口座は、直すことも消すこともできない。
  const rest = `asset-accounts/${other.id}`;
  expect((await call("PUT", rest, draft())).status).toBe(404);
  expect((await call("DELETE", rest)).status).toBe(404);
  // 同じ月の記録を消しても、別のグループの記録は残る。
  await saved("2026-12", [{ accountId: mine.id, amount: 100 }]);
  expect((await call("DELETE", others)).status).toBe(204);
  group = otherGroup;
  const after = await call("GET", "assets", undefined, USER2);
  expect(await after.json()).toEqual({
    accounts: [other],
    records: [{ month: "2026-12", balances }],
  });
});

test.each([-1, 0.5, 10_000_000_000, null, "100"])(
  "金額%jは保存できない",
  async (amount) => {
    const { id } = await create();
    const res = await call("PUT", "asset-records/2026-12", {
      balances: [{ accountId: id, amount }],
    });
    expect(res.status).toBe(400);
    expect((await assets()).records).toEqual([]);
  },
);

test("口座がない記録と、同じ口座が2つある記録は保存できない", async () => {
  const { id } = await create();
  const same = { accountId: id, amount: 1 };
  expect((await save("2026-12", [])).status).toBe(400);
  expect((await save("2026-12", [same, same])).status).toBe(400);
});

test.each(["2026-13", "2026-1", "x"])("月「%s」は使えない", async (month) => {
  const { id } = await create();
  expect((await save(month, [{ accountId: id, amount: 1 }])).status).toBe(404);
  expect((await call("DELETE", `asset-records/${month}`)).status).toBe(404);
});

test("1つの月の記録だけを消せる", async () => {
  const { id } = await create();
  await saved("2026-11", [{ accountId: id, amount: 1 }]);
  await saved("2026-12", [{ accountId: id, amount: 2 }]);
  expect((await call("DELETE", "asset-records/2026-12")).status).toBe(204);
  expect((await assets()).records.map(({ month }) => month)).toEqual([
    "2026-11",
  ]);
});

test("口座を直しても記録は残り、口座を消すとその金額も消える", async () => {
  const a = await create();
  const b = await create({ name: "現金", kind: "cash" });
  await saved("2026-12", [
    { accountId: a.id, amount: 100 },
    { accountId: b.id, amount: 200 },
  ]);

  const change = { name: "C年金", kind: "pension", memberId: null };
  const updated = await call("PUT", `asset-accounts/${a.id}`, change);
  expect(updated.status).toBe(200);
  expect(await updated.json()).toEqual({ id: a.id, ...change });
  expect((await assets()).records[0]?.balances).toHaveLength(2);

  expect((await call("DELETE", `asset-accounts/${a.id}`)).status).toBe(204);
  expect(await assets()).toEqual({
    accounts: [b],
    records: [
      { month: "2026-12", balances: [{ accountId: b.id, amount: 200 }] },
    ],
  });
  expect((await call("DELETE", `asset-accounts/${a.id}`)).status).toBe(404);
});

test("メンバーでない人の口座にはできない", async () => {
  const outsider = (await createGroup(USER2)).myMemberId;
  await expectNotMember(
    await call("POST", "asset-accounts", draft({ memberId: outsider })),
  );
  const account = await create();
  await expectNotMember(
    await call(
      "PUT",
      `asset-accounts/${account.id}`,
      draft({ memberId: outsider }),
    ),
  );
  expect((await assets()).accounts).toEqual([account]);
});

test.each([
  ["name", { name: " " }],
  ["kind", { kind: "loan" }],
  ["memberId", { memberId: undefined }],
])("口座の%sが正しくなければ断る", async (path, change) => {
  const res = await call("POST", "asset-accounts", draft(change));
  expect(res.status).toBe(400);
  expect(await res.json()).toMatchObject({ error: { fields: [{ path }] } });
});

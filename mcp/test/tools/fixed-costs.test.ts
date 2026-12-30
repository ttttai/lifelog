import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { recordId } from "../../src/records/record-id";
import {
  connect,
  fakeLifelog,
  GROUP_ID,
  ME,
  PARTNER,
  type Sent,
} from "../fake-api";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-03-15T03:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
});

const revision = (effectiveMonth: string, amount: number) => ({
  effectiveMonth,
  amount,
  category: { id: "cat-food", name: "食費", color: "orange" },
  split: { method: "half" },
  shares: [
    { memberId: ME, amount: amount / 2 },
    { memberId: PARTNER, amount: amount / 2 },
  ],
  dayOfMonth: 27,
});
const rent = {
  id: "fixed-1",
  name: "家賃",
  endMonth: null as string | null,
  version: 3,
  revisions: [revision("2027-01", 80000), revision("2027-06", 90000)],
};
const list = (cost = rent) => ({ "GET fixed-costs": { fixedCosts: [cost] } });
const put = { "PUT fixed-costs/fixed-1": rent };
const end = { "PUT fixed-costs/fixed-1/end": rent };

const newCost = {
  name: "ネット",
  amount: 4000,
  categoryId: "cat-food",
  split: { method: "single", memberId: ME },
  dayOfMonth: 10,
  startMonth: "2027-04",
};

test("固定費を追加する", async () => {
  const fake = fakeLifelog({
    "GET fixed-costs": { fixedCosts: [] },
    "POST fixed-costs": ({ body }: Sent) => body as object,
  });
  const { call } = await connect(fake);
  const { data } = await call("add_fixed_cost", {
    ...newCost,
    sourceId: "a:1",
  });
  const id = recordId(GROUP_ID, "fixed_cost", "a:1");
  expect(data).toMatchObject({ results: [{ status: "saved", id }] });
  expect(fake.writes()).toMatchObject([{ body: { ...newCost, id } }]);
});

test("登録済みの固定費は、変えずに知らせる", async () => {
  const id = recordId(GROUP_ID, "fixed_cost", "a:1");
  const fake = fakeLifelog(list({ ...rent, id }));
  const { call } = await connect(fake);
  const { data } = await call("add_fixed_cost", {
    ...newCost,
    sourceId: "a:1",
  });
  expect(data).toMatchObject({ results: [{ status: "already_exists", id }] });
  expect(fake.writes()).toEqual([]);
});

test("省いた項目は、その月の内容のままにする", async () => {
  const fake = fakeLifelog({ ...list(), ...put });
  const { call } = await connect(fake);
  await call("change_fixed_cost", {
    id: "fixed-1",
    effectiveMonth: "2027-07",
    amount: 95000,
  });
  expect(fake.writes()).toEqual([
    {
      method: "PUT",
      path: "fixed-costs/fixed-1",
      body: {
        name: "家賃",
        amount: 95000,
        categoryId: "cat-food",
        split: { method: "half" },
        dayOfMonth: 27,
        effectiveMonth: "2027-07",
        version: 3,
      },
    },
  ]);
});

test.each([
  ["過去の月", "2027-02", "過去の月"],
  ["後の月の変更が消えるとき", "2027-04", "2027-06"],
])("%s は、確かめてから変える", async (_, effectiveMonth, warning) => {
  const fake = fakeLifelog({ ...list(), ...put });
  const { call } = await connect(fake);
  const change = { id: "fixed-1", effectiveMonth, amount: 85000 };

  const first = await call("change_fixed_cost", change);
  expect(first.data).toMatchObject({ status: "needs_confirmation" });
  expect(first.text).toContain(warning);
  expect(fake.writes()).toEqual([]);

  await call("change_fixed_cost", { ...change, confirmed: true });
  expect(fake.writes()).toHaveLength(1);
});

test("名前だけなら、過去の月からでもすぐに変える", async () => {
  const fake = fakeLifelog({ ...list(), ...put });
  const { call } = await connect(fake);
  await call("change_fixed_cost", {
    id: "fixed-1",
    effectiveMonth: "2027-01",
    name: "新居の家賃",
  });
  expect(fake.writes()).toMatchObject([{ body: { name: "新居の家賃" } }]);
});

test.each([
  ["fixed-1", "2026-12", "始まる月より前"],
  ["fixed-1", "2027-1", "月を正しく"],
  ["fixed-9", "2027-04", "見つかりません"],
])(
  "%s を %s から変えられないときは、理由を返す",
  async (id, effectiveMonth, message) => {
    const fake = fakeLifelog(list());
    const { call } = await connect(fake);
    const result = await call("change_fixed_cost", {
      id,
      effectiveMonth,
      amount: 1,
    });
    expect(result.isError).toBe(true);
    expect(result.text).toContain(message);
    expect(fake.writes()).toEqual([]);
  },
);

test.each([
  ["今月で終える", null, "2027-03"],
  ["先月で終える", null, "2027-02"],
  ["今月で終わるものを、終わりなしに戻す", "2027-03", null],
])("%s ときは、すぐに変える", async (_, current, endMonth) => {
  const fake = fakeLifelog({ ...list({ ...rent, endMonth: current }), ...end });
  const { call } = await connect(fake);
  await call("end_fixed_cost", { id: "fixed-1", endMonth });
  expect(fake.writes()).toEqual([
    {
      method: "PUT",
      path: "fixed-costs/fixed-1/end",
      body: { endMonth, version: 3 },
    },
  ]);
});

test.each([
  ["過去の月の分が消える", null, "2027-01"],
  ["過去の月の分が増える", "2027-01", null],
])("%s 終わりの変更は、確かめてから行う", async (_, current, endMonth) => {
  const fake = fakeLifelog({ ...list({ ...rent, endMonth: current }), ...end });
  const { call } = await connect(fake);
  const first = await call("end_fixed_cost", { id: "fixed-1", endMonth });
  expect(first.data).toMatchObject({ status: "needs_confirmation" });
  expect(first.text).toContain("過去の月");
  expect(fake.writes()).toEqual([]);
  await call("end_fixed_cost", { id: "fixed-1", endMonth, confirmed: true });
  expect(fake.writes()).toHaveLength(1);
});

test("削除の前に、過去の月の分も消えることを知らせる", async () => {
  const fake = fakeLifelog({
    ...list(),
    "DELETE fixed-costs/fixed-1": () => new Response(null, { status: 204 }),
  });
  const { call } = await connect(fake);
  const first = await call("delete_fixed_cost", { id: "fixed-1" });
  expect(first.text).toContain("過去の月の分もすべて消えます");
  expect(first.text).toContain("end_fixed_cost");
  expect(first.text).toContain("家賃");
  expect(fake.writes()).toEqual([]);
  await call("delete_fixed_cost", { id: "fixed-1", confirmed: true });
  expect(fake.writes()).toHaveLength(1);
});

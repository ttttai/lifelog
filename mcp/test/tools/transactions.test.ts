import { expect, test } from "vitest";
import { connect, fakeLifelog, ME, PARTNER, type Sent } from "../fake-api";

const food = { name: "食費", color: "orange" };
const expense = {
  id: "tx-1",
  version: 2,
  kind: "expense",
  amount: 1000,
  date: "2027-01-10",
  categoryId: "cat-food",
  note: "スーパー",
  split: {
    method: "custom",
    shares: [
      { memberId: ME, amount: 700 },
      { memberId: PARTNER, amount: 300 },
    ],
  },
  category: food,
  shares: [],
};
const income = {
  id: "tx-2",
  version: 1,
  kind: "income",
  amount: 200000,
  date: "2027-01-25",
  categoryId: "cat-salary",
  note: null,
  memberId: ME,
  category: { name: "給与", color: "amber" },
  shares: [],
};
const newExpense = {
  kind: "expense",
  amount: 800,
  date: "2027-01-10",
  categoryId: "cat-food",
};
const saved = { "POST transactions": ({ body }: Sent) => body as object };

test("支出と収入を追加する", async () => {
  const fake = fakeLifelog(saved);
  const { call } = await connect(fake);
  await call("add_transactions", {
    transactions: [
      { ...newExpense, split: { method: "half" } },
      { ...newExpense, kind: "income", memberId: ME, note: "臨時" },
    ],
  });
  expect(fake.writes().map(({ body }) => body)).toEqual([
    {
      ...newExpense,
      id: expect.any(String),
      note: null,
      split: { method: "half" },
    },
    {
      ...newExpense,
      id: expect.any(String),
      kind: "income",
      memberId: ME,
      note: "臨時",
    },
  ]);
});

test("支出の分け方と、収入を受け取った人は省けない", async () => {
  const fake = fakeLifelog(saved);
  const { call } = await connect(fake);
  const { data } = await call("add_transactions", {
    transactions: [newExpense, { ...newExpense, kind: "income" }],
  });
  expect(data).toMatchObject({
    status: "invalid",
    errors: [
      { index: 0, path: "split" },
      { index: 1, path: "memberId" },
    ],
  });
  expect(fake.writes()).toEqual([]);
});

test("支出に受け取った人を付けたら、無視せずに断る", async () => {
  const fake = fakeLifelog(saved);
  const { call } = await connect(fake);
  const result = await call("add_transactions", {
    transactions: [{ ...newExpense, split: { method: "half" }, memberId: ME }],
  });
  expect(result.text).toContain("memberIdは収入だけ");
  expect(fake.writes()).toEqual([]);
});

test("指定した項目だけを変える", async () => {
  const fake = fakeLifelog({
    "GET transactions/tx-2": income,
    "PUT transactions/tx-2": { ...income, version: 2 },
  });
  const { call } = await connect(fake);
  await call("update_transaction", { id: "tx-2", amount: 210000 });
  const { id, category, shares, ...draft } = income;
  expect(fake.writes()).toEqual([
    {
      method: "PUT",
      path: "transactions/tx-2",
      body: { ...draft, amount: 210000 },
    },
  ]);
});

test("負担額を個別に決めた支出の金額だけを変えると、断る", async () => {
  const fake = fakeLifelog({ "GET transactions/tx-1": expense });
  const { call } = await connect(fake);
  const result = await call("update_transaction", { id: "tx-1", amount: 1200 });
  expect(result).toMatchObject({
    isError: true,
    text: "負担額の合計を支出の金額と同じにしてください",
  });
  expect(fake.writes()).toEqual([]);
});

test.each([
  ["tx-1", { memberId: ME }, "memberIdは収入だけ"],
  ["tx-2", { split: { method: "half" } }, "splitは支出だけ"],
])("%s に合わない項目 %o は、無視せずに断る", async (id, changes, message) => {
  const fake = fakeLifelog({
    "GET transactions/tx-1": expense,
    "GET transactions/tx-2": income,
  });
  const { call } = await connect(fake);
  const result = await call("update_transaction", { id, ...changes });
  expect(result.isError).toBe(true);
  expect(result.text).toContain(message);
  expect(fake.writes()).toEqual([]);
});

test("削除は、内容を見せてから行う", async () => {
  const fake = fakeLifelog({
    "GET transactions/tx-1": expense,
    "DELETE transactions/tx-1": () => new Response(null, { status: 204 }),
  });
  const { call } = await connect(fake);
  const first = await call("delete_transactions", { ids: ["tx-1"] });
  expect(first.text).toContain("スーパー");
  expect(fake.writes()).toEqual([]);
  await call("delete_transactions", { ids: ["tx-1"], confirmed: true });
  expect(fake.writes()).toHaveLength(1);
});

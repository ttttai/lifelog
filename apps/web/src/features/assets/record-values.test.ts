import type { AssetsResponse } from "@lifelog/contract";
import { expect, test } from "vitest";
import { sampleAssets } from "../../test-api";
import { parseAssetAmount, parseRecord, recordRows } from "./record-values";

const initials = (month: string, data: AssetsResponse = sampleAssets) =>
  recordRows(data, month).map(({ initial }) => initial);

test("記録のない月には、1つ前の記録の金額を入れておく", () => {
  expect(initials("2027-01")).toEqual(["500", "100", "400", "0"]);
  expect(recordRows(sampleAssets, "2027-01")[0]?.before).toBe(500);
});

test("記録のある月には、その月の金額を入れ、前の記録と比べる", () => {
  expect(initials("2026-11")).toEqual(["450", "150", "300", "0"]);
  expect(
    recordRows(sampleAssets, "2026-11").map(({ before }) => before),
  ).toEqual([500, undefined, undefined, undefined]);
});

test("記録のある月にまだない口座は、前の金額を入れて、未記録とわかるようにする", () => {
  const [a] = sampleAssets.accounts;
  const data = {
    accounts: a ? [a, { ...a, id: "b" }] : [],
    records: [
      {
        month: "2026-11",
        balances: [
          { accountId: "a", amount: 1 },
          { accountId: "b", amount: 7 },
        ],
      },
      { month: "2026-12", balances: [{ accountId: "a", amount: 1 }] },
    ],
  };
  expect(recordRows(data, "2026-12")).toMatchObject([
    { initial: "1", isUnsaved: false },
    { initial: "7", isUnsaved: true },
  ]);
  // まだ記録していない月では、どの口座も同じなので出さない。
  expect(recordRows(data, "2027-01")).toMatchObject([
    { isUnsaved: false },
    { isUnsaved: false },
  ]);
});

test("その月にまだなかった口座は、空のまま保存でき、金額を送らない", () => {
  const rows = recordRows(sampleAssets, "2026-10");
  expect(rows.map(({ isOptional }) => isOptional)).toEqual([
    false,
    true,
    true,
    true,
  ]);
  expect(parseRecord(rows, { a: "1,200" })).toEqual({
    balances: [{ accountId: "a", amount: 1200 }],
  });
  // すべて空では、記録にならない。
  expect(parseRecord(recordRows(sampleAssets, "2026-08"), {})).toEqual({
    errors: { a: "金額を入力してください" },
  });
});

test("まだ金額のない口座と、消した金額は、入力を求める", () => {
  const account = sampleAssets.accounts[0];
  const data = { accounts: account ? [account] : [], records: [] };
  expect(parseRecord(recordRows(data, "2027-01"), {})).toEqual({
    errors: { a: "金額を入力してください" },
  });
  expect(parseRecord(recordRows(sampleAssets, "2027-01"), { a: "" })).toEqual({
    errors: { a: "金額を入力してください" },
  });
});

test.each([
  ["０", { amount: 0 }],
  ["￥1,234", { amount: 1234 }],
  ["-5", { error: "金額は数字で入力してください" }],
  ["10000000000", { error: "金額は9,999,999,999円以下で入力してください" }],
])("「%s」を読む", (text, expected) => {
  expect(parseAssetAmount(text)).toEqual(expected);
});

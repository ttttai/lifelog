import type { AssetAccount, AssetsResponse } from "@lifelog/contract";
import { expect, test } from "vitest";
import { assetView, chartMonths } from "./asset-view";

const record = (month: string, amounts: Record<string, number>) => ({
  month,
  balances: Object.entries(amounts).map(([accountId, amount]) => ({
    accountId,
    amount,
  })),
});
const account = (
  id: string,
  kind: AssetAccount["kind"],
  memberId: string | null,
): AssetAccount => ({ id, name: id, kind, memberId });

const data: AssetsResponse = {
  accounts: [
    account("a", "bank", "m1"),
    account("shared", "bank", null),
    account("c", "securities", "m2"),
  ],
  records: [
    record("2026-09", { a: 100 }),
    record("2026-11", { a: 150, shared: 10, c: 1000 }),
    record("2026-12", { a: 120, shared: 10, c: 1100 }),
  ],
};

test("グラフの右端は最後に記録した月で、期間の分だけさかのぼる", () => {
  expect(chartMonths(data.records)).toHaveLength(12);
  expect(chartMonths(data.records, "6m")).toEqual([
    "2026-07",
    "2026-08",
    "2026-09",
    "2026-10",
    "2026-11",
    "2026-12",
  ]);
  expect(chartMonths(data.records, "3y")[0]).toBe("2024-01");
  // 「すべて」は最初の記録から。短くても6か月は並べる。
  expect(chartMonths(data.records, "all")).toHaveLength(6);
  expect(
    chartMonths([record("2020-01", {}), ...data.records], "all"),
  ).toHaveLength(84);
  expect(chartMonths([])).toEqual([]);
});

test("1つ前の記録と比べ、前の月でなければ月を書く", () => {
  const view = assetView(data, {});
  expect(view?.month).toBe("2026-12");
  expect(view?.totalOf("2026-12")).toBe(1230);
  expect(view?.changeOf("2026-12")).toEqual({ since: "前月", amount: 70 });
  expect(view?.changeOf("2026-11")).toEqual({ since: "9月末", amount: 1060 });
  expect(view?.changeOf("2026-09")).toBeUndefined();
  expect(view?.changeOf("2026-10")).toBeUndefined();
});

test("メンバーと種類で絞り、二人の口座は全体だけに入れる", () => {
  expect(assetView(data, { member: "m1" })?.totalOf("2026-12")).toBe(120);
  expect(assetView(data, { kind: "bank" })?.totalOf("2026-12")).toBe(130);
  // 相手の口座だけの月は、記録がないものとして扱う。
  const partner = assetView(data, { member: "m2", asOf: "2026-09" });
  expect(partner?.totalOf("2026-09")).toBeUndefined();
  expect(partner?.isRecorded).toBe(true);
});

test("グラフにない月を指定したら、最後の月にする", () => {
  expect(assetView(data, { asOf: "2020-01" })?.month).toBe("2026-12");
  expect(assetView({ accounts: [], records: [] }, {})).toBeUndefined();
});

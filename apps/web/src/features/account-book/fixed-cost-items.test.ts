import type { FixedCost } from "@lifelog/contract";
import { describe, expect, test } from "vitest";
import { sampleFixedCost, sampleGroup, sampleRevision } from "../../test-api";
import { fixedCostSections } from "./fixed-cost-items";

const housing = { id: "housing", name: "住居", color: "blue" } as const;
const half = (amount: number) => ({
  amount,
  category: housing,
  split: { method: "half" } as const,
  shares: [
    { memberId: "m1", amount: amount / 2 },
    { memberId: "m2", amount: amount / 2 },
  ],
});
const rent = sampleFixedCost({
  name: "家賃",
  endMonth: "2027-09",
  revisions: [
    sampleRevision({ ...half(98_000), effectiveMonth: "2026-10" }),
    sampleRevision({ ...half(100_000), effectiveMonth: "2027-04" }),
    // 終わった後の変更は、終了を取り消すまで効かない。
    sampleRevision({ ...half(120_000), effectiveMonth: "2027-12" }),
  ],
});
const phone = sampleFixedCost({
  name: "スマホ",
  revisions: [sampleRevision({ amount: 3000, effectiveMonth: "2027-02" })],
});

const show = (costs: FixedCost[], month: string, member?: string) => {
  const { current, upcoming, ended, total } = fixedCostSections(costs, {
    month,
    members: sampleGroup.members,
    member,
  });
  const line = ({ title, amount, plan }: (typeof current)[number]) =>
    [title, amount, plan].filter((each) => each !== undefined).join(" ");
  return {
    current: current.map(line),
    upcoming: upcoming.map(line),
    ended: ended.map(line),
    total,
  };
};

describe("fixedCostSections", () => {
  test.each([
    [
      "2026-09",
      [],
      ["家賃 98000 2026年10月から", "スマホ 3000 2027年2月から"],
      [],
      0,
    ],
    [
      "2026-10",
      ["家賃 98000 2027年4月から￥100,000"],
      ["スマホ 3000 2027年2月から"],
      [],
      98_000,
    ],
    [
      "2027-03",
      ["家賃 98000 4月から￥100,000", "スマホ 3000"],
      [],
      [],
      101_000,
    ],
    ["2027-04", ["家賃 100000 9月まで", "スマホ 3000"], [], [], 103_000],
    ["2027-09", ["家賃 100000 9月まで", "スマホ 3000"], [], [], 103_000],
    ["2027-10", ["スマホ 3000"], [], ["家賃 100000 2027年9月まで"], 3000],
  ])("%sの表示", (month, current, upcoming, ended, total) => {
    expect(show([rent, phone], month)).toEqual({
      current,
      upcoming,
      ended,
      total,
    });
  });

  test("メンバーを選ぶと負担額になり、負担のないものは含めない", () => {
    expect(show([rent, phone], "2027-03", "m2")).toEqual({
      current: ["家賃 49000 4月から￥50,000"],
      upcoming: [],
      ended: [],
      total: 49_000,
    });
  });

  test("金額の変わらない変更は、金額を書かずに知らせる", () => {
    const moved = sampleFixedCost({
      revisions: [
        sampleRevision(),
        sampleRevision({ effectiveMonth: "2027-04", dayOfMonth: 5 }),
      ],
    });
    expect(show([moved], "2027-01").current).toEqual([
      "固定費 1000 4月から内容が変わります",
    ]);
  });

  test("行には、カテゴリ、毎月の日付、払う人、分け方を並べる", () => {
    const [item] = fixedCostSections([rent], {
      month: "2027-01",
      members: sampleGroup.members,
    }).current;
    expect(item?.details).toBe("住居・毎月27日・たろうが支払い・割り勘");
  });
});

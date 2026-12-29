import { describe, expect, test } from "vitest";
import { sampleFixedCost, sampleGroup, sampleRevision } from "../../test-api";
import { changeNotes, contentAt } from "./fixed-cost-form-values";

const rent = sampleFixedCost({
  name: "家賃",
  revisions: [
    sampleRevision({ amount: 98_000, effectiveMonth: "2026-10" }),
    sampleRevision({ amount: 105_000, effectiveMonth: "2027-08" }),
  ],
});
const twice = sampleFixedCost({
  ...rent,
  revisions: [
    ...rent.revisions,
    sampleRevision({ amount: 110_000, effectiveMonth: "2028-02" }),
  ],
});
const PAST = "始めの月から変えるので、過去の月の金額も変わります";

const notes = (
  cost: typeof rent,
  month: string,
  { amount = "100,000", thisMonth = "2027-01" } = {},
) =>
  changeNotes({
    cost,
    month,
    content: { ...contentAt(cost, month, sampleGroup), amount },
    thisMonth,
    group: sampleGroup,
  }).map(({ text }) => text);

describe("changeNotes", () => {
  test.each([
    [
      rent,
      "2027-04",
      [
        "3月までの金額は￥98,000のまま変わりません",
        "8月からの￥105,000への変更は、なくなります",
      ],
    ],
    [
      rent,
      "2027-01",
      [
        "2026年12月までの金額は￥98,000のまま変わりません",
        "8月からの￥105,000への変更は、なくなります",
      ],
    ],
    [rent, "2027-08", ["7月までの金額は￥98,000のまま変わりません"]],
    [rent, "2027-09", ["8月までの金額は￥105,000のまま変わりません"]],
    [
      rent,
      "2026-10",
      [PAST, "2027年8月からの￥105,000への変更は、なくなります"],
    ],
    [
      twice,
      "2027-04",
      [
        "3月までの金額は￥98,000のまま変わりません",
        "8月以降の変更は、なくなります",
      ],
    ],
  ])("変わらない月と、なくなる変更を書く %#", (cost, month, expected) => {
    expect(notes(cost, month)).toEqual(expected);
  });

  test("始めの月から変えても、過去の月がなければ書かない", () => {
    const next = sampleFixedCost({
      revisions: [sampleRevision({ effectiveMonth: "2027-01" })],
    });
    expect(notes(next, "2027-01")).toEqual([]);
  });

  test("なくなる変更で金額が変わらないなら、金額を書かない", () => {
    const moved = sampleFixedCost({
      revisions: [
        sampleRevision({ effectiveMonth: "2027-01" }),
        sampleRevision({ effectiveMonth: "2027-08", dayOfMonth: 5 }),
      ],
    });
    expect(notes(moved, "2027-01")).toEqual(["8月からの変更は、なくなります"]);
  });

  test("その月の内容のままなら、名前だけの変更なので何も書かない", () => {
    expect(notes(rent, "2027-04", { amount: "98,000" })).toEqual([]);
  });

  test("カスタムの分け方も、変えなければ名前だけの変更とみなす", () => {
    const shares = [
      { memberId: "m1", amount: 700 },
      { memberId: "m2", amount: 300 },
    ];
    const custom = sampleFixedCost({
      revisions: [
        sampleRevision({ split: { method: "custom", shares }, shares }),
      ],
    });
    expect(notes(custom, "2027-04", { amount: "1,000" })).toEqual([]);
  });

  test("金額を消した途中でも、変わらない月を書く", () => {
    expect(notes(rent, "2027-09", { amount: "" })).toEqual([
      "8月までの金額は￥105,000のまま変わりません",
    ]);
  });
});

import { describe, expect, test } from "vitest";
import { sampleFixedCost, sampleGroup, sampleRevision } from "../../test-api";
import {
  changeNotes,
  checkFixedCostValues,
  contentAt,
} from "./fixed-cost-form-values";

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
    [
      rent,
      "2027-08",
      [
        "7月までの金額は￥98,000のまま変わりません",
        "8月からの￥105,000への変更は、置き換わります",
      ],
    ],
    // 前の月の金額が1つでなければ、金額を書かない。
    [rent, "2027-09", ["8月までの金額は変わりません"]],
    [twice, "2028-03", ["2月までの金額は変わりません"]],
    [
      twice,
      "2027-08",
      [
        "7月までの金額は￥98,000のまま変わりません",
        "8月からの￥105,000への変更は、置き換わります",
        "2028年2月からの￥110,000への変更は、なくなります",
      ],
    ],
    [
      twice,
      "2027-04",
      [
        "3月までの金額は￥98,000のまま変わりません",
        "8月以降の変更は、なくなります",
      ],
    ],
    [
      rent,
      "2026-10",
      [
        "2027年8月からの￥105,000への変更は、なくなります",
        "2026年10月から変えるので、過去の月の記録も変わります",
      ],
    ],
    [
      rent,
      "2026-11",
      [
        "10月までの金額は￥98,000のまま変わりません",
        "2027年8月からの￥105,000への変更は、なくなります",
        "2026年11月から変えるので、過去の月の記録も変わります",
      ],
    ],
  ])(
    "変わらない月、なくなる変更、過去の月の順に書く %#",
    (cost, month, expected) => {
      expect(notes(cost, month)).toEqual(expected);
    },
  );

  test("日付だけを変えても、過去の月の記録が変わることを書く", () => {
    const [first] = rent.revisions;
    expect(
      changeNotes({
        cost: { ...rent, revisions: first ? [first] : [] },
        month: "2026-10",
        content: {
          ...contentAt(rent, "2026-10", sampleGroup),
          dayOfMonth: 5,
        },
        thisMonth: "2027-01",
        group: sampleGroup,
      }),
    ).toEqual([
      {
        text: "2026年10月から変えるので、過去の月の記録も変わります",
        warning: true,
      },
    ]);
  });

  test("始めの月から変えても、過去の月がなければ書かない", () => {
    const next = sampleFixedCost({
      revisions: [sampleRevision({ effectiveMonth: "2027-01" })],
    });
    expect(notes(next, "2027-01")).toEqual([]);
  });

  test("なくなる変更や置き換わる変更で金額が変わらないなら、金額を書かない", () => {
    const moved = sampleFixedCost({
      revisions: [
        sampleRevision({ effectiveMonth: "2027-01" }),
        sampleRevision({ effectiveMonth: "2027-08", dayOfMonth: 5 }),
      ],
    });
    expect(notes(moved, "2027-01")).toEqual(["8月からの変更は、なくなります"]);
    expect(notes(moved, "2027-08")).toEqual([
      "7月までの金額は￥1,000のまま変わりません",
      "8月からの変更は、置き換わります",
    ]);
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
      "8月までの金額は変わりません",
    ]);
  });
});

test("相手が「一人」で登録した固定費は、金額を変えても相手の負担のまま変わらない", () => {
  const split = { method: "single", memberId: "m2" } as const;
  const gym = sampleFixedCost({ revisions: [sampleRevision({ split })] });
  const content = {
    ...contentAt(gym, "2027-01", sampleGroup),
    amount: "2,000",
  };

  expect(
    checkFixedCostValues(
      { name: "ジム", month: "2027-01" },
      content,
      sampleGroup,
    ),
  ).toMatchObject({ draft: { amount: 2000, split } });
});

import { expect, test } from "vitest";
import {
  hasSameSplit,
  remainingShare,
  type Split,
  splitAmount,
  splitFrom,
} from "./split";

const memberIds = ["a", "b"];

test("5,000円の割り勘は、2,500円ずつになる", () => {
  expect(
    splitAmount({
      amount: 5000,
      payerId: "a",
      memberIds,
      split: { method: "half" },
    }),
  ).toEqual([
    { memberId: "a", amount: 2500 },
    { memberId: "b", amount: 2500 },
  ]);
});

test.each([
  ["a", 2501, 2500],
  ["b", 2500, 2501],
])(
  "5,001円の割り勘は、払った人が2,501円、相手が2,500円になる: %s",
  (payerId, a, b) => {
    expect(
      splitAmount({
        amount: 5001,
        payerId,
        memberIds,
        split: { method: "half" },
      }),
    ).toEqual([
      { memberId: "a", amount: a },
      { memberId: "b", amount: b },
    ]);
  },
);

test("1円の割り勘は、払った人が1円、相手が0円になる", () => {
  expect(
    splitAmount({
      amount: 1,
      payerId: "b",
      memberIds,
      split: { method: "half" },
    }),
  ).toEqual([
    { memberId: "a", amount: 0 },
    { memberId: "b", amount: 1 },
  ]);
});

test("一人は、払った人と違う人の全額負担にもできる", () => {
  const single = (memberId: string) =>
    splitAmount({
      amount: 3000,
      payerId: "a",
      memberIds,
      split: { method: "single", memberId },
    });

  expect(single("a")).toEqual([
    { memberId: "a", amount: 3000 },
    { memberId: "b", amount: 0 },
  ]);
  expect(single("b")).toEqual([
    { memberId: "a", amount: 0 },
    { memberId: "b", amount: 3000 },
  ]);
  expect(single("x")).toBeUndefined();
});

test("カスタムは指定どおりに分け、指定のない人は0円にする", () => {
  const custom = (shares: { memberId: string; amount: number }[]) =>
    splitAmount({
      amount: 1000,
      payerId: "a",
      memberIds,
      split: { method: "custom", shares },
    });

  expect(
    custom([
      { memberId: "b", amount: 300 },
      { memberId: "a", amount: 700 },
    ]),
  ).toEqual([
    { memberId: "a", amount: 700 },
    { memberId: "b", amount: 300 },
  ]);
  expect(custom([{ memberId: "b", amount: 1000 }])).toEqual([
    { memberId: "a", amount: 0 },
    { memberId: "b", amount: 1000 },
  ]);
});

test.each<[string, [string, number][]]>([
  [
    "合計が足りない",
    [
      ["a", 500],
      ["b", 499],
    ],
  ],
  [
    "合計が多い",
    [
      ["a", 500],
      ["b", 501],
    ],
  ],
  [
    "知らない人がいる",
    [
      ["a", 500],
      ["x", 500],
    ],
  ],
  [
    "0円の知らない人がいる",
    [
      ["a", 1000],
      ["x", 0],
    ],
  ],
  [
    "同じ人が2回いる",
    [
      ["a", 500],
      ["a", 500],
    ],
  ],
  [
    "負の負担額がある",
    [
      ["a", 1001],
      ["b", -1],
    ],
  ],
  [
    "小数の負担額がある",
    [
      ["a", 500.5],
      ["b", 499.5],
    ],
  ],
  ["誰もいない", []],
])("カスタムで、%sものを断る", (_, shares) => {
  expect(
    splitAmount({
      amount: 1000,
      payerId: "a",
      memberIds,
      split: {
        method: "custom",
        shares: shares.map(([memberId, amount]) => ({ memberId, amount })),
      },
    }),
  ).toBeUndefined();
});

test("メンバーが1人なら、一人だけを受け付ける", () => {
  const alone = (split: Split) =>
    splitAmount({ amount: 1000, payerId: "a", memberIds: ["a"], split });

  expect(alone({ method: "single", memberId: "a" })).toEqual([
    { memberId: "a", amount: 1000 },
  ]);
  expect(alone({ method: "half" })).toBeUndefined();
  expect(
    alone({ method: "custom", shares: [{ memberId: "a", amount: 1000 }] }),
  ).toBeUndefined();
});

test("払った人がメンバーでなければ断る", () => {
  for (const split of [
    { method: "half" },
    { method: "single", memberId: "a" },
  ] satisfies Split[]) {
    expect(
      splitAmount({ amount: 1000, payerId: "x", memberIds, split }),
    ).toBeUndefined();
  }
});

test("保存した負担額から、同じ負担額になる分け方に戻せる", () => {
  const splits: Split[] = [
    { method: "single", memberId: "b" },
    { method: "half" },
    {
      method: "custom",
      shares: [
        { memberId: "a", amount: 1 },
        { memberId: "b", amount: 1000 },
      ],
    },
  ];
  for (const split of splits) {
    const shares = splitAmount({
      amount: 1001,
      payerId: "a",
      memberIds,
      split,
    });
    expect(shares && splitFrom(split.method, shares)).toEqual(split);
  }
});

test("相手が参加する前の一人の負担は、参加した後に分け直しても変わらない", () => {
  const before = [{ memberId: "a", amount: 1000 }];

  expect(
    splitAmount({
      amount: 1000,
      payerId: "a",
      memberIds,
      split: splitFrom("single", before),
    }),
  ).toEqual([...before, { memberId: "b", amount: 0 }]);
});

test.each([
  [5000, 3000, 2000],
  [5000, 0, 5000],
  [5000, 5000, 0],
])("%d円のうち片方が%d円なら、残りは%d円になる", (amount, typed, rest) => {
  expect(remainingShare(amount, typed)).toBe(rest);
});

test.each([5001, -1, 0.5, Number.NaN])(
  "片方の負担額が%d円では、5,000円の残りは決まらない",
  (typed) => {
    expect(remainingShare(5000, typed)).toBeUndefined();
  },
);

test("分け方が同じかを、選んだ内容で比べる", () => {
  const single = (memberId: string): Split => ({ method: "single", memberId });
  const custom = (amounts: Record<string, number>): Split => ({
    method: "custom",
    shares: Object.entries(amounts).map(([memberId, amount]) => ({
      memberId,
      amount,
    })),
  });
  const half: Split = { method: "half" };

  for (const [a, b] of [
    [single("a"), single("a")],
    [half, half],
    [custom({ a: 1, b: 2 }), custom({ b: 2, a: 1 })],
    // 書いていないメンバーの負担は0円。
    [custom({ a: 3 }), custom({ a: 3, b: 0 })],
  ] as const) {
    expect(hasSameSplit(a, b)).toBe(true);
    expect(hasSameSplit(b, a)).toBe(true);
  }
  for (const [a, b] of [
    [single("a"), single("b")],
    [single("a"), half],
    [single("a"), custom({ a: 3 })],
    [half, custom({ a: 1, b: 1 })],
    [custom({ a: 1, b: 2 }), custom({ a: 2, b: 1 })],
    [custom({ a: 3 }), custom({ a: 2, b: 1 })],
  ] as const) {
    expect(hasSameSplit(a, b)).toBe(false);
    expect(hasSameSplit(b, a)).toBe(false);
  }
});

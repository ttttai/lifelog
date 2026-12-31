import { expect, test } from "vitest";
import { frequentCategories, recentUsePeriod } from "./frequent-categories";

const categories = ["a", "b", "c", "d", "e", "f", "g", "h", "i"].map((id) => ({
  id,
  hidden: false,
}));
const chosen = (uses: Record<string, number>, from = categories) =>
  frequentCategories(from, new Map(Object.entries(uses)))
    .map(({ id }) => id)
    .join("");

test("多く使った7つを、設定で決めた順のまま選ぶ", () => {
  expect(chosen({ i: 9, h: 8, g: 7, f: 6, e: 5, d: 4, c: 3, b: 2, a: 1 })).toBe(
    "cdefghi",
  );
});

test("使った記録が足りなければ、設定で決めた順で埋める", () => {
  expect(chosen({})).toBe("abcdefg");
  expect(chosen({ i: 1 })).toBe("abcdefi");
});

test("件数が同じなら、設定で先にあるものを選ぶ", () => {
  expect(chosen({ g: 1, h: 1, i: 1, a: 2, b: 2, c: 2, d: 2, e: 2 })).toBe(
    "abcdegh",
  );
});

test("非表示のものは、多く使っていても選ばない", () => {
  const withHidden = categories.map((each) => ({
    ...each,
    hidden: each.id === "a",
  }));
  expect(chosen({ a: 100 }, withHidden)).toBe("bcdefgh");
});

test("7つ以下なら、すべて選ぶ", () => {
  expect(chosen({ c: 1 }, categories.slice(0, 3))).toBe("abc");
});

test.each([
  ["2027-01-14", "2026-10-14"],
  // 2月31日はない。
  ["2027-05-31", "2027-02-28"],
])("%sに数えるのは、3か月前の同じ日から今日まで", (today, from) => {
  expect(recentUsePeriod(today)).toEqual({ from, to: today });
});

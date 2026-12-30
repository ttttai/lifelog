import { expect, test } from "vitest";
import { formatSignedYen, formatTypedYen, formatYen, parseYen } from "./yen";

test("金額は全角の円記号と桁区切りで表す", () => {
  expect(formatYen(0)).toBe("￥0");
  expect(formatYen(9_999_999)).toBe("￥9,999,999");
});

test("符号付きの金額は、0には符号を付けない", () => {
  expect(formatSignedYen(0)).toBe("￥0");
  expect(formatSignedYen(1000)).toBe("＋￥1,000");
  expect(formatSignedYen(-1000)).toBe("−￥1,000");
});

test.each([
  ["1234", 1234],
  ["1,234", 1234],
  ["￥１，２３４円", 1234],
  [" ¥ 1 234　", 1234],
  ["１２、０００", 12_000],
  ["0", 0],
  ["0500", 500],
])("「%s」は%d円と読む", (text, amount) => {
  expect(parseYen(text)).toBe(amount);
});

test.each([
  "",
  " ",
  "円",
  "-500",
  "−500",
  "ー５００",
  "12.5",
  "１２．５",
  "1e3",
  "0x10",
  "千円",
])("「%s」は金額として読まない", (text) => {
  expect(parseYen(text)).toBeUndefined();
});

test("桁の多すぎる数も、整数として読む", () => {
  expect(parseYen("9".repeat(400))).toBe(Number.MAX_SAFE_INTEGER);
});

// 「|」はカーソルの位置。
test.each([
  ["1234|", "1,234|"],
  ["1|234", "1|,234"],
  ["1,2349|", "12,349|"],
  ["91|,234", "91|,234"],
  ["1,9|234", "19|,234"],
  ["￥１，２３４円|", "1,234|"],
  // 先頭を消して打ち直しても、残りの0が消えない。
  ["|,000", "|000"],
  ["2|000", "2|,000"],
  ["|", "|"],
  // 読めない文字は、打ったまま残す。
  ["-|500", "-|500"],
  ["1,234.5|", "1,234.5|"],
  ["1,2a|34", "1,2a|34"],
])("「%s」と打つと「%s」になる", (typed, shown) => {
  const next = formatTypedYen(typed.replace("|", ""), typed.indexOf("|"));
  expect(
    `${next.text.slice(0, next.caret)}|${next.text.slice(next.caret)}`,
  ).toBe(shown);
});

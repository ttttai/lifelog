import { expect, test } from "vitest";
import { formatSignedYen, formatYen } from "./format-money";

test("金額は全角の円記号と桁区切りで表す", () => {
  expect(formatYen(0)).toBe("￥0");
  expect(formatYen(9_999_999)).toBe("￥9,999,999");
});

test("符号付きの金額は、0には符号を付けない", () => {
  expect(formatSignedYen(0)).toBe("￥0");
  expect(formatSignedYen(1000)).toBe("＋￥1,000");
  expect(formatSignedYen(-1000)).toBe("−￥1,000");
});

import { expect, test } from "vitest";
import { parseDisplayName } from "./display-name";

test.each([
  ["  たろう  ", "たろう"],
  ["　たろう　", "たろう"],
  ["あ".repeat(20), "あ".repeat(20)],
  ["🍣".repeat(20), "🍣".repeat(20)],
])("表示名は前後の空白を除いて受け付ける: %s", (input, value) => {
  expect(parseDisplayName(input)).toEqual({ ok: true, value });
});

test.each([
  ["", "empty"],
  ["   ", "empty"],
  ["　", "empty"],
  ["あ".repeat(21), "too_long"],
  ["🍣".repeat(21), "too_long"],
] as const)("表示名として断る: %s", (input, reason) => {
  expect(parseDisplayName(input)).toEqual({ ok: false, reason });
});

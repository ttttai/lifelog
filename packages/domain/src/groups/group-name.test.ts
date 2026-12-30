import { expect, test } from "vitest";
import { parseGroupName } from "./group-name";

test.each([
  ["　ふたりの家 ", "ふたりの家"],
  ["あ".repeat(30), "あ".repeat(30)],
  ["🍣".repeat(30), "🍣".repeat(30)],
])("グループ名は前後の空白を除いて受け付ける: %s", (input, value) => {
  expect(parseGroupName(input)).toEqual({ ok: true, value });
});

test.each([
  ["", "empty"],
  [" 　", "empty"],
  ["あ".repeat(31), "too_long"],
] as const)("グループ名として断る: %s", (input, reason) => {
  expect(parseGroupName(input)).toEqual({ ok: false, reason });
});

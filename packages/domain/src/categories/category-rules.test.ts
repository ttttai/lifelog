import { expect, test } from "vitest";
import {
  CATEGORY_COLORS,
  type CategoryColor,
  type CategoryDraft,
  checkCategory,
} from "./category-rules";

const draft: CategoryDraft = { name: "旅行", color: "teal" };

test.each<[string, Partial<CategoryDraft>, keyof CategoryDraft, string]>([
  ["空の名前", { name: "" }, "name", "empty"],
  ["空白だけの名前", { name: " 　" }, "name", "empty"],
  ["21文字の名前", { name: "あ".repeat(21) }, "name", "too_long"],
  [
    "一覧にない色",
    { color: "rose" as CategoryColor },
    "color",
    "invalid_color",
  ],
])("%sは断る", (_, change, path, reason) => {
  expect(checkCategory({ ...draft, ...change })).toEqual({
    ok: false,
    errors: [{ path, reason }],
  });
});

test("誤りは項目ごとに1つずつ、まとめて返す", () => {
  expect(checkCategory({ name: "", color: "" as CategoryColor })).toEqual({
    ok: false,
    errors: [
      { path: "name", reason: "empty" },
      { path: "color", reason: "invalid_color" },
    ],
  });
});

test("前後の空白を除く", () => {
  expect(checkCategory({ ...draft, name: "　家族 旅行 " })).toEqual({
    ok: true,
    value: { ...draft, name: "家族 旅行" },
  });
});

test("上限ちょうどの20文字は通る", () => {
  // 絵文字は1文字と数える。
  const value = { ...draft, name: "🎉".repeat(20) };

  expect(checkCategory(value)).toEqual({ ok: true, value });
});

test("用意した24色は、どれも選べる", () => {
  expect(CATEGORY_COLORS).toHaveLength(24);
  for (const color of CATEGORY_COLORS) {
    expect(checkCategory({ ...draft, color })).toEqual({
      ok: true,
      value: { ...draft, color },
    });
  }
});

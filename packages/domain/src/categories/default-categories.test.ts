import { expect, test } from "vitest";
import { checkCategory } from "./category-rules";
import { DEFAULT_CATEGORIES } from "./default-categories";

test("最初から用意するカテゴリは、種類ごとに決めた順と色で並ぶ", () => {
  const listed = (kind: string) =>
    DEFAULT_CATEGORIES.filter((each) => each.kind === kind)
      .map(({ name, color }) => `${name} ${color}`)
      .join("、");

  expect(listed("expense")).toBe(
    "食費 green、日用品 teal、住居 blue、水道光熱 amber、通信 sky、交通 orange、娯楽 violet、医療 red、その他 slate",
  );
  expect(listed("income")).toBe("給与 green、その他 slate");
  expect(DEFAULT_CATEGORIES).toHaveLength(11);
});

test("最初から用意するカテゴリは、自分で足すときの決まりも満たす", () => {
  for (const { name, color } of DEFAULT_CATEGORIES) {
    expect(checkCategory({ name, color })).toEqual({
      ok: true,
      value: { name, color },
    });
  }
});

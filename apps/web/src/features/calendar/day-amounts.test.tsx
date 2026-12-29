import { render, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { DayAmounts } from "./day-amounts";

const amounts = (expense: number, income = 0) => {
  const { container } = render(
    <DayAmounts expense={expense} income={income} faint={false} />,
  );
  return within(container).getAllByTestId("calendar-amount");
};
// 同じ場所に出す、狭い画面用と広い画面用の文字。
const texts = (amount: number) =>
  amounts(amount).flatMap((line) =>
    [...line.querySelectorAll("span")].map(({ textContent }) => textContent),
  );
const size = (amount: number) =>
  /text-\[[^\]]+\]/.exec(amounts(amount)[0]?.innerHTML ?? "")?.[0];

test("支出の下に、「+」を付けた収入を出し、0円のものは出さない", () => {
  expect(amounts(2380, 520_000).map((line) => line.textContent)).toEqual([
    "2,380",
    "+520,000",
  ]);
  expect(amounts(0, 1).map((line) => line.textContent)).toEqual(["+1"]);
  expect(amounts(1).map((line) => line.textContent)).toEqual(["1"]);
});

test("文字数が増えるごとに、3段階で字を小さくする", () => {
  const steps = [98_000, 142_000, 1_234_567].map(size);

  expect(new Set(steps).size).toBe(3);
  expect(size(980)).toBe(steps[0]);
  expect(size(9_999_999)).toBe(steps[2]);
});

test.each([
  [10_000_000, "1,000万", "10,000,000"],
  [99_999_999, "9,999万", "99,999,999"],
  [123_456_789, "12,345万", "123,456,789"],
])("狭い画面では万円未満を切り捨てる: %i", (amount, narrow, wide) => {
  expect(texts(amount)).toEqual([narrow, wide]);
});

test("広い画面にも入らなければ、どちらでも万円未満を切り捨てる", () => {
  expect(texts(1_234_567_890)).toEqual(["123,456万"]);
});

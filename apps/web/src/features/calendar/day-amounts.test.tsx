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
const size = (expense: number, income = 0) =>
  /text-\[[^\]]+\]/.exec(amounts(expense, income)[0]?.innerHTML ?? "")?.[0];

test("支出の下に、「+」を付けた収入を出し、0円のものは出さない", () => {
  expect(amounts(2380, 520_000).map((line) => line.textContent)).toEqual([
    "2,380",
    "+520,000",
  ]);
  expect(amounts(0, 1).map((line) => line.textContent)).toEqual(["+1"]);
  expect(amounts(1).map((line) => line.textContent)).toEqual(["1"]);
});

test("収入は、支出と同じ大きさと太さで出す", () => {
  const [expense, income] = amounts(2380, 2380);
  const look = (line?: HTMLElement) =>
    [...(line?.classList ?? [])].filter((name) => /font-|--cap/.test(name));

  expect(look(income)).toContain("font-bold");
  expect(look(income)).toEqual(look(expense));
  expect(size(0, 2380)).toBe(size(2380));
});

test("文字数が増えるごとに、段階を分けて字を小さくする", () => {
  const income = (amount: number) => size(0, amount);
  const steps = [
    size(98_000),
    size(142_000),
    income(142_000),
    income(288_880_000),
    income(1_288_880_000),
  ];

  expect(new Set(steps).size).toBe(5);
  expect(size(980)).toBe(steps[0]);
  expect(size(88_880_000)).toBe(steps[0]);
  expect(size(288_880_000)).toBe(steps[1]);
  expect(size(1_288_880_000)).toBe(steps[3]);
});

test("収入だけの日は、2行入らない高さでも収入を出す", () => {
  const isHidden = (line?: HTMLElement) =>
    line?.classList.contains("single:hidden");

  expect(amounts(2380, 520_000).map(isHidden)).toEqual([false, true]);
  expect(amounts(0, 520_000).map(isHidden)).toEqual([false]);
});

test.each([
  [1_000_000, "100万", "1,000,000"],
  [9_999_999, "999万", "9,999,999"],
  [99_999_999, "9,999万", "99,999,999"],
  [123_456_789, "12,345万", "123,456,789"],
])("狭い画面では万円未満を切り捨てる: %i", (amount, narrow, wide) => {
  expect(texts(amount)).toEqual([narrow, wide]);
});

test("狭い画面でも、100万円未満は正確に出す", () => {
  expect(texts(999_999)).toEqual(["999,999"]);
});

test("広い画面にも入らなければ、どちらでも万円未満を切り捨てる", () => {
  expect(texts(1_234_567_890)).toEqual(["123,456万"]);
});

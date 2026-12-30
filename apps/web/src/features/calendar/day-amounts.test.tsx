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
test("支出の下に、「+」を付けた収入を出し、0円のものは出さない", () => {
  expect(amounts(2380, 520_000).map((line) => line.textContent)).toEqual([
    "2,380",
    "+520,000",
  ]);
  expect(amounts(0, 1).map((line) => line.textContent)).toEqual(["+1"]);
  expect(amounts(1).map((line) => line.textContent)).toEqual(["1"]);
});

test("金額の桁数や、支出か収入かによらず、同じ大きさと太さで出す", () => {
  const looks = [
    ...amounts(1, 1),
    ...amounts(98_000, 98_000),
    ...amounts(142_000, 142_000),
    ...amounts(88_880_000, 1_288_880_000),
  ].flatMap((line) =>
    [line, ...line.querySelectorAll("*")].map((element) =>
      [...element.classList].filter((name) =>
        /font-|text-\[|--cap|--longest/.test(name),
      ),
    ),
  );
  const own = looks.filter((names) => names.length > 0);

  // 大きさと太さは行だけに付け、中の文字には付けない。
  expect(own).toHaveLength(8);
  expect(new Set(own.map(String)).size).toBe(1);
  expect(own[0]).toContain("font-bold");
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
])("狭い画面では、入らない桁を切り捨てる: %i", (amount, narrow, wide) => {
  expect(texts(amount)).toEqual([narrow, wide]);
});

test("狭い画面でも、100万円未満は正確に出す", () => {
  expect(texts(999_999)).toEqual(["999,999"]);
});

test("広い画面にも入らなければ、どちらでも入らない桁を切り捨てる", () => {
  expect(texts(100_000_000)).toEqual(["1億"]);
  expect(texts(123_456_789)).toEqual(["1.2億"]);
  expect(texts(1_234_567_890)).toEqual(["12.3億"]);
});

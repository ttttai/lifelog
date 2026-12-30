import { render } from "@testing-library/react";
import { expect, test } from "vitest";
import { MonthSummary } from "./month-summary";

const text = () => document.body.textContent;

test("予定の件数と、未完了のTodoの件数を出す", () => {
  render(<MonthSummary view="schedule" events={13} openTodos={8} />);

  expect(text()).toBe("予定13件未完了のTodo8件");
});

test("予定を読み終わるまでは、件数を0件と言わない", () => {
  render(<MonthSummary view="schedule" openTodos={8} />);

  expect(text()).toBe("予定–件未完了のTodo8件");
});

test("Todoを読み終わるまでは、件数を0件と言わない", () => {
  render(<MonthSummary view="schedule" events={13} />);

  expect(text()).toBe("予定13件未完了のTodo–件");
});

const renderAmounts = (expense: number, income: number) =>
  render(
    <MonthSummary
      view="account-book"
      totals={{ expense, income, balance: income - expense }}
    />,
  );

test.each([
  [240_150, 520_000, "支出￥240,150収入￥520,000収支＋￥279,850"],
  [3000, 2000, "支出￥3,000収入￥2,000収支−￥1,000"],
  [500, 500, "支出￥500収入￥500収支￥0"],
])("支出、収入、符号を付けた収支を出す: %i、%i", (expense, income, shown) => {
  renderAmounts(expense, income);

  expect(text()).toBe(shown);
});

test("家計簿を読み終わるまでは、金額を0円と言わない", () => {
  render(<MonthSummary view="account-book" />);

  expect(text()).toBe("支出–収入–収支–");
});

test("金額の字は、合わせて33文字まで同じ大きさで出し、それより長い月だけ小さくする", () => {
  const sizes = [
    // 合わせて6文字、27文字、33文字、34文字、43文字。
    [0, 0],
    [999_999, 1_999_998],
    [99_999_999, 9_999_999],
    [99_999_999, 199_999_997],
    [1_000_000_000, 9_999_999_999],
  ].map(([expense = 0, income = 0]) => {
    const { unmount } = renderAmounts(expense, income);
    const classes = [...document.querySelectorAll(".font-bold")].map(
      ({ className }) => /text-\[length:[^\]]+\]/.exec(className)?.[0],
    );
    unmount();
    // 3つとも同じ大きさにする。
    expect(new Set(classes).size).toBe(1);
    return classes[0];
  });

  expect(sizes[0]).toBe(sizes[1]);
  expect(sizes[1]).toBe(sizes[2]);
  expect(sizes[3]).toBe(sizes[4]);
  expect(new Set(sizes).size).toBe(2);
});

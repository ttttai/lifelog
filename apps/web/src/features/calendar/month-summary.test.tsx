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

test.each([
  [240_150, 520_000, "＋￥279,850"],
  [3000, 2000, "−￥1,000"],
  [500, 500, "￥0"],
])(
  "収支は支出と収入から計算し、符号を付ける: 支出%i、収入%i",
  (expense, income, balance) => {
    render(
      <MonthSummary view="account-book" expense={expense} income={income} />,
    );

    expect(text()).toContain(`収支${balance}`);
  },
);

test.each([
  // 合わせて25文字。画面の見本の金額。
  [240_150, 520_000, false],
  // 合わせて27文字。
  [999_999, 1_999_998, true],
])(
  "金額が長いときだけ、狭い画面の文字を小さくする: 支出%i、収入%i",
  (expense, income, compact) => {
    render(
      <MonthSummary view="account-book" expense={expense} income={income} />,
    );

    const amounts = [...document.querySelectorAll(".font-bold")];
    expect(amounts).toHaveLength(3);
    for (const amount of amounts) {
      expect(amount.classList.contains("max-md:text-[11px]")).toBe(compact);
    }
  },
);

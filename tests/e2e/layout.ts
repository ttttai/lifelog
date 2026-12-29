import type { Page } from "@playwright/test";

const boxes = (elements: Element[]) =>
  elements.map((element) => element.getBoundingClientRect().toJSON());

// 表、全マス、集計欄、切り替えの位置と大きさ。
export async function layout(page: Page) {
  return {
    table: await page.getByRole("table").evaluateAll(boxes),
    cells: await page.getByRole("cell").evaluateAll(boxes),
    summary: await page.getByTestId("month-summary").evaluateAll(boxes),
    switches: await page.getByRole("group").evaluateAll(boxes),
  };
}

// 見出しの行の、矢印と月と「今日」。
export async function headingLayout(page: Page) {
  return {
    heading: await page.getByRole("heading", { level: 1 }).evaluateAll(boxes),
    buttons: await page
      .getByRole("button", { name: /^(前の月|次の月|今日)$/ })
      .evaluateAll(boxes),
  };
}

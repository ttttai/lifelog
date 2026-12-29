import type { Page } from "@playwright/test";

const boxes = (elements: Element[]) =>
  elements.map((element) => element.getBoundingClientRect().toJSON());

// シートを開いている間は後ろが読み上げの対象から外れるので、隠れたものも探す。
const hidden = { includeHidden: true };

// 表、全マス、集計欄、切り替えの位置と大きさ。
export async function layout(page: Page) {
  return {
    table: await page.getByRole("grid", hidden).evaluateAll(boxes),
    cells: await page.getByRole("gridcell", hidden).evaluateAll(boxes),
    summary: await page.getByTestId("month-summary").evaluateAll(boxes),
    switches: await page.getByRole("group", hidden).evaluateAll(boxes),
  };
}

// 見出しの行の、矢印と月と「今日」。
export async function headingLayout(page: Page) {
  return {
    heading: await page
      .getByRole("heading", { level: 1, ...hidden })
      .evaluateAll(boxes),
    buttons: await page
      .getByRole("button", { name: /^(前の月|次の月|今日)$/, ...hidden })
      .evaluateAll(boxes),
  };
}

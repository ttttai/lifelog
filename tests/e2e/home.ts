import type { Page } from "@playwright/test";

// 最初の画面はカレンダーで、見出しは表示中の月。
export const homeHeading = (page: Page) =>
  page.getByRole("heading", { level: 1, name: /^\d{4}年\d{1,2}月$/ });

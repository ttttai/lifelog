import { screen } from "@testing-library/react";

// 最初の画面はカレンダーで、見出しは表示中の月。
export const HOME_HEADING = /^\d{4}年\d{1,2}月$/;

export const findHome = () =>
  screen.findByRole("heading", { level: 1, name: HOME_HEADING });

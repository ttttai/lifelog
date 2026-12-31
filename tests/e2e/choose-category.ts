import { expect, type Page } from "@playwright/test";

/** 支出と収入の入力画面に並んでいるカテゴリを選ぶ。 */
export async function chooseCategory(page: Page, name: string) {
  const category = page
    .getByRole("group", { name: "カテゴリ", exact: true })
    .getByRole("radio", { name, exact: true });
  await category.check();
  await expect(category).toBeChecked();
}

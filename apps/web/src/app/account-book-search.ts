import type { AccountBookTab } from "../features/account-book/account-book-screen";

/** 家計簿の表示を決める、検索パラメータ。月とメンバーは、カレンダーと同じものを使う。 */
export type AccountBookSearch = {
  tab?: AccountBookTab;
  /** 明細を絞り込むカテゴリ。 */
  category?: string;
};

// 正しくない値はないものとして扱う。知らないカテゴリは画面で外す。
export const validateAccountBookSearch = ({
  tab,
  category,
}: Record<string, unknown>): AccountBookSearch =>
  tab === "entries"
    ? { tab, category: typeof category === "string" ? category : undefined }
    : { tab: undefined, category: undefined };

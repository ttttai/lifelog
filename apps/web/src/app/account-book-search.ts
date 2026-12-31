import { parseYearMonth, type YearMonth } from "@lifelog/contract";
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
}: Record<string, unknown>): AccountBookSearch => ({
  tab:
    tab === "budget" || tab === "entries" || tab === "fixed-costs"
      ? tab
      : undefined,
  category:
    tab === "entries" && typeof category === "string" ? category : undefined,
});

/** 固定費の編集だけで使う検索パラメータ。 */
export type EditFixedCostSearch = {
  /** 最初に選んでおく、いつから変えるかの月。今月より後の月の内容から開いたときに付ける。 */
  from?: YearMonth;
};

export const validateEditFixedCostSearch = ({
  from,
}: Record<string, unknown>): EditFixedCostSearch => ({
  from: typeof from === "string" ? parseYearMonth(from) : undefined,
});

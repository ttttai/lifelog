import type { LocalDate, TransactionKind } from "@lifelog/contract";

/** 検索の結果の1行。予定、Todo、明細を同じ形にそろえたもの。 */
export type SearchItem = {
  key: string;
  record: { type: "event" | "todo" | "transaction" | "fixedCost"; id: string };
  title: string;
  /** 2行目に出す、種類、カテゴリ、誰のものか。 */
  details: string;
  /** 締切のないTodoはnull。 */
  startDate: LocalDate | null;
  /** 1日だけなら、startDateと同じ。 */
  endDate: LocalDate | null;
  /** カテゴリの色。Todoにはない。 */
  colorClass?: string;
  checkbox?: "open" | "done";
  isOverdue?: boolean;
  /** 日数の代わりに出す金額。 */
  amount?: { kind: TransactionKind; value: number };
};

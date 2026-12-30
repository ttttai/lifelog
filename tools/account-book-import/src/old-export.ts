/** 「わが家計」から取り出したJSON。列の名前は「わが家計」のテーブルのまま。 */
export type OldExport = {
  /** UTCのISO 8601。 */
  exported_at: string;
  groups: { id: string; name: string }[];
  members: {
    id: string;
    group_id: string;
    display_name: string;
    status: "active" | "removed";
  }[];
  categories: {
    id: string;
    group_id: string;
    type: "expense" | "income";
    name: string;
    color: string;
    sort_order: number;
    archived_at: string | null;
  }[];
  transactions: {
    id: string;
    group_id: string;
    type: "expense" | "income";
    amount_minor: number;
    /** `YYYY-MM-DD` */
    transaction_date: string;
    category_id: string;
    recipient_member_id: string | null;
    memo: string | null;
    created_at: string;
  }[];
  /** 負担が0円のメンバーの行はない。 */
  transaction_allocations: Allocation<"transaction_id">[];
  recurring_transactions: {
    id: string;
    group_id: string;
    type: "expense" | "income";
    name: string;
    amount_minor: number;
    day_of_month: number;
    /** 月の1日の日付。 */
    start_month: string;
    end_month: string | null;
    category_id: string;
    memo: string | null;
    created_at: string;
  }[];
  recurring_transaction_allocations: Allocation<"recurring_transaction_id">[];
};

type Allocation<Key extends string> = Record<Key, string> & {
  member_id: string;
  amount_minor: number;
};

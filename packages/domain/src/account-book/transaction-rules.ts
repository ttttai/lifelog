import { isCalendarDate } from "../calendar/local-date";
import type { LocalDate } from "../calendar/month-grid";
import { parseOptionalText } from "../text/parse-text";
import { type ShareProblem, type Split, shareProblem } from "./split";

export const AMOUNT_MAX = 99_999_999;
export const TRANSACTION_NOTE_MAX_LENGTH = 2000;

export const TRANSACTION_KINDS = ["expense", "income"] as const;

export type TransactionKind = (typeof TRANSACTION_KINDS)[number];

type CommonDraft = {
  /** 円の整数。 */
  amount: number;
  date: LocalDate;
  categoryId: string;
  note: string | null;
};

export type ExpenseDraft = CommonDraft & { kind: "expense"; split: Split };
export type IncomeDraft = CommonDraft & {
  kind: "income";
  /** 受け取った人。 */
  memberId: string;
};
export type TransactionDraft = ExpenseDraft | IncomeDraft;

/** 片方にしかない項目も含む。 */
export type TransactionField = keyof ExpenseDraft | keyof IncomeDraft;

export type AmountProblem = "not_integer" | "too_small" | "too_large";

export type TransactionProblem =
  | AmountProblem
  | ShareProblem
  | "invalid_date"
  | "too_long"
  // 次の4つは、保存するときに確かめる。
  | "kind_changed"
  | "not_member"
  | "category_unavailable"
  // グループに相手がいないか、メンバーでない人が負担する。
  | "split_unavailable";

export type TransactionError = {
  path: TransactionField;
  reason: TransactionProblem;
};

export function amountProblem(amount: number): AmountProblem | undefined {
  if (!Number.isInteger(amount)) return "not_integer";
  if (amount < 1) return "too_small";
  return amount > AMOUNT_MAX ? "too_large" : undefined;
}

export function splitProblem(
  amount: number,
  split: Split,
): ShareProblem | undefined {
  if (split.method !== "custom") return undefined;
  const reason = shareProblem(amount, split.shares);
  // 金額が正しくないと、合計は比べられない。
  return reason === "share_total_mismatch" && amountProblem(amount)
    ? undefined
    : reason;
}

export function checkTransaction(
  draft: TransactionDraft,
):
  | { ok: true; value: TransactionDraft }
  | { ok: false; errors: TransactionError[] } {
  const errors: TransactionError[] = [];

  const wrongAmount = amountProblem(draft.amount);
  if (wrongAmount) errors.push({ path: "amount", reason: wrongAmount });

  if (!isCalendarDate(draft.date)) {
    errors.push({ path: "date", reason: "invalid_date" });
  }

  if (draft.kind === "expense") {
    const reason = splitProblem(draft.amount, draft.split);
    if (reason) errors.push({ path: "split", reason });
  }

  const note = parseOptionalText(draft.note, TRANSACTION_NOTE_MAX_LENGTH);
  if (!note.ok) errors.push({ path: "note", reason: note.reason });

  if (!note.ok || errors.length > 0) return { ok: false, errors };
  return { ok: true, value: { ...draft, note: note.value } };
}

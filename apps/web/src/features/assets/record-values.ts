import {
  type AssetAccount,
  type AssetBalance,
  type AssetsResponse,
  assetAmountSchema,
  balanceToRecord,
  type YearMonth,
} from "@lifelog/contract";
import { parseYen } from "../../lib/yen";

export type RecordRow = {
  account: AssetAccount;
  /** 最初に入れておく金額。その月の記録、なければ1つ前の記録の金額。どちらもなければ空。 */
  initial: string;
  /** 1つ前の記録の金額。 */
  before?: number;
  /** その月の記録はあるのに、この口座の金額はまだない。前の金額を入れておくが、保存はされていない。 */
  isUnsaved: boolean;
  /** まだなかった口座なので、空のまま保存できる。 */
  isOptional: boolean;
};

export function recordRows(
  { accounts, records }: AssetsResponse,
  month: YearMonth,
): RecordRow[] {
  return accounts.map((account) => {
    const { current, previous, isMissing, canOmit } = balanceToRecord(
      records,
      account.id,
      month,
    );
    return {
      account,
      initial: (current ?? previous)?.toLocaleString("en-US") ?? "",
      before: previous,
      isUnsaved: isMissing && previous !== undefined,
      isOptional: canOmit,
    };
  });
}

/** 口座ごとの、直した金額。直していない口座は入らない。 */
export type RecordEdits = Record<string, string>;

export const typedAmount = (
  { account, initial }: RecordRow,
  edits: RecordEdits,
) => edits[account.id] ?? initial;

/** 入力された金額をAPIと同じ規則で確かめる。 */
export function parseAssetAmount(
  text: string,
): { amount: number; error?: undefined } | { error: string } {
  // 読めない金額は、空のときと違う理由になるように、数でない値にする。
  const amount =
    text.trim() === "" ? undefined : (parseYen(text) ?? Number.NaN);
  const parsed = assetAmountSchema.safeParse(amount);
  return parsed.success
    ? { amount: parsed.data }
    : { error: parsed.error.issues[0]?.message ?? "" };
}

export type RecordErrors = Record<string, string>;

export function parseRecord(
  rows: RecordRow[],
  edits: RecordEdits,
): { balances: AssetBalance[]; errors?: undefined } | { errors: RecordErrors } {
  const balances: AssetBalance[] = [];
  const errors: RecordErrors = {};
  for (const row of rows) {
    const { id } = row.account;
    const text = typedAmount(row, edits);
    if (row.isOptional && text.trim() === "") continue;
    const parsed = parseAssetAmount(text);
    if (parsed.error === undefined) {
      balances.push({ accountId: id, amount: parsed.amount });
    } else {
      errors[id] = parsed.error;
    }
  }
  const [first] = rows;
  // すべての口座がまだなかった月でも、1つは入れないと記録にならない。
  if (first && balances.length === 0 && Object.keys(errors).length === 0) {
    errors[first.account.id] = "金額を入力してください";
  }
  return Object.keys(errors).length > 0 ? { errors } : { balances };
}

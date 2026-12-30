import type { LocalDate, YearMonth } from "../calendar/month-grid";
import { addMonths, toYearMonth } from "../calendar/year-month";

export const ASSET_AMOUNT_MAX = 9_999_999_999;

export type AssetBalance = {
  accountId: string;
  /** 月末の金額。円の整数。 */
  amount: number;
};

export type AssetRecord = { month: YearMonth; balances: AssetBalance[] };

export type AssetAmountProblem = "not_integer" | "too_small" | "too_large";

/** 残高なので、0円も使える。 */
export function assetAmountProblem(
  amount: number,
): AssetAmountProblem | undefined {
  if (!Number.isInteger(amount)) return "not_integer";
  if (amount < 0) return "too_small";
  return amount > ASSET_AMOUNT_MAX ? "too_large" : undefined;
}

/** memberIdを省くと全体。二人の口座は、どちらの分とも決められないので、全体だけに入れる。 */
export const accountsFor = <Account extends { memberId: string | null }>(
  accounts: Account[],
  memberId?: string,
): Account[] =>
  memberId === undefined
    ? accounts
    : accounts.filter((account) => account.memberId === memberId);

/** その記録の、渡した口座の金額の合計。 */
export function assetTotal(
  record: AssetRecord,
  accounts: { id: string }[],
): number {
  const ids = new Set(accounts.map(({ id }) => id));
  return record.balances
    .filter(({ accountId }) => ids.has(accountId))
    .reduce((sum, { amount }) => sum + amount, 0);
}

/** その月か、なければそれより前で一番新しい記録の、渡した口座の合計。その口座の金額がない記録は使わない。 */
export function latestAssetTotal(
  records: AssetRecord[],
  accounts: { id: string }[],
  month: YearMonth,
): { month: YearMonth; total: number } | undefined {
  const ids = new Set(accounts.map(({ id }) => id));
  const record = records.findLast(
    (each) =>
      each.month <= month &&
      each.balances.some(({ accountId }) => ids.has(accountId)),
  );
  return record && { month: record.month, total: assetTotal(record, accounts) };
}

/** その月の金額を入れるときに使う、1つの口座の金額と、空のままにできるか。 */
export function balanceToRecord(
  records: AssetRecord[],
  accountId: string,
  month: YearMonth,
): {
  /** その月の記録の金額。 */
  current?: number;
  /** 1つ前の記録の金額。 */
  previous?: number;
  /** その月の記録はあるのに、この口座の金額だけがまだない。 */
  isMissing: boolean;
  /** その月より後にできた口座なので、金額を入れなくてもよい。 */
  canOmit: boolean;
} {
  const amounts = records.flatMap((record) => {
    const balance = record.balances.find(
      (each) => each.accountId === accountId,
    );
    return balance ? [{ month: record.month, amount: balance.amount }] : [];
  });
  const current = amounts.find((each) => each.month === month)?.amount;
  const previous = amounts.findLast((each) => each.month < month)?.amount;
  return {
    current,
    previous,
    isMissing:
      current === undefined && records.some((record) => record.month === month),
    canOmit:
      current === undefined && previous === undefined && amounts.length > 0,
  };
}

/** 月の前半は、まだ先月末の分を入れることが多い。 */
const LAST_DAY_FOR_PREVIOUS_MONTH = 15;

/** 次に月末の金額を入れる月。どの月も記録してあればundefined。 */
export function monthToRecord(
  today: LocalDate,
  recorded: YearMonth[],
): YearMonth | undefined {
  const thisMonth = toYearMonth(today);
  const candidates =
    Number(today.slice(8)) <= LAST_DAY_FOR_PREVIOUS_MONTH
      ? [addMonths(thisMonth, -1), thisMonth]
      : [thisMonth];
  return candidates.find((month) => !recorded.includes(month));
}

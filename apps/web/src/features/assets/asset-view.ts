import {
  type AssetAccount,
  type AssetKind,
  type AssetRecord,
  type AssetsResponse,
  accountsFor,
  addMonths,
  assetTotal,
  type YearMonth,
} from "@lifelog/contract";
import { shortMonthLabel } from "../../lib/date-label";
import { formatSignedYen } from "../../lib/yen";

/** グラフの期間。省略すると1年。 */
export type AssetRange = "6m" | "3y" | "all";

/** 資産の表示を決める、検索パラメータ。 */
export type AssetSearch = {
  range?: AssetRange;
  /** 金額を出す月。省略すると、最後に記録した月。 */
  asOf?: YearMonth;
};

const lengths = { "6m": 6, "1y": 12, "3y": 36 };

/** グラフに並べる月。右端は、最後に記録した月。 */
export function chartMonths(
  records: AssetRecord[],
  range?: AssetRange,
): YearMonth[] {
  const first = records[0]?.month;
  const last = records.at(-1)?.month;
  if (!first || !last) return [];
  // 記録が少ないうちは、「すべて」でも棒が太くなりすぎないようにする。
  const start =
    range === "all"
      ? [first, addMonths(last, 1 - lengths["6m"])].sort()[0]
      : addMonths(last, 1 - lengths[range ?? "1y"]);
  const months = [last];
  while (months[0] !== start) {
    months.unshift(addMonths(months[0] as YearMonth, -1));
  }
  return months;
}

const amountIn = (record: AssetRecord | undefined, account: AssetAccount) =>
  record?.balances.find(({ accountId }) => accountId === account.id)?.amount;

/** 1つ前の記録との差。増えた理由は分けない。 */
export type AssetChange = { since: string; amount: number };

export const changeText = ({ since, amount }: AssetChange) =>
  `${since}より ${formatSignedYen(amount)}`;

/** 選んだメンバーと種類の口座だけにして、表示する月の金額をまとめる。まだ記録がなければundefined。 */
export function assetView(
  data: AssetsResponse,
  {
    member,
    kind,
    range,
    asOf,
  }: AssetSearch & { member?: string; kind?: AssetKind },
) {
  const accounts = accountsFor(data.accounts, member).filter(
    (account) => !kind || account.kind === kind,
  );
  const ids = new Set(accounts.map(({ id }) => id));
  // 選んだ口座の金額がない月は、記録がないものとして扱う。
  const records = data.records.filter(({ balances }) =>
    balances.some(({ accountId }) => ids.has(accountId)),
  );
  const months = chartMonths(data.records, range);
  const month = asOf && months.includes(asOf) ? asOf : months.at(-1);
  if (!month) return undefined;

  const recordOf = (target: YearMonth) =>
    records.find((record) => record.month === target);
  const previousOf = (target: YearMonth) =>
    records.findLast((record) => record.month < target);
  const totalOf = (target: YearMonth, of: { id: string }[] = accounts) => {
    const record = recordOf(target);
    return record && assetTotal(record, of);
  };
  return {
    accounts,
    months,
    month,
    /** 相手の口座だけでも、その月の記録があるか。 */
    isRecorded: data.records.some((record) => record.month === month),
    /** 記録がなければundefined。 */
    totalOf,
    /** その月の1つ前の記録との差。どちらかの記録がなければundefined。 */
    changeOf(target: YearMonth): AssetChange | undefined {
      const total = totalOf(target);
      const previous = previousOf(target);
      if (total === undefined || !previous) return undefined;
      return {
        since:
          previous.month === addMonths(target, -1)
            ? "前月"
            : `${shortMonthLabel(previous.month, target)}末`,
        amount: total - assetTotal(previous, accounts),
      };
    },
    /** 選んだ月の、口座の金額と、1つ前の記録との差。 */
    accountAmount(account: AssetAccount) {
      const amount = amountIn(recordOf(month), account);
      const before = amountIn(previousOf(month), account);
      return {
        amount,
        change:
          amount === undefined || before === undefined
            ? undefined
            : amount - before,
      };
    },
  };
}

export type AssetView = NonNullable<ReturnType<typeof assetView>>;

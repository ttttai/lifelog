import type { DatabaseSync } from "node:sqlite";
import {
  addMonths,
  amountFor,
  type FixedCost,
  fixedCostEntries,
  type Share,
  todayInJapan,
  toYearMonth,
} from "@lifelog/domain";
import type { Settings } from "./convert";
import type { OldExport } from "./old-export";

/** キーは `月|種類|カテゴリの番号|メンバーの番号か"all"`。0円は数えない。 */
export type Totals = Map<string, { count: number; amount: number }>;

function add(totals: Totals, key: string, amount: number) {
  if (amount === 0) return;
  const total = totals.get(key) ?? { count: 0, amount: 0 };
  totals.set(key, { count: total.count + 1, amount: total.amount + amount });
}

/** 固定費は、この月の分まで数える。 */
const lastMonthOf = (old: OldExport) =>
  toYearMonth(todayInJapan(new Date(old.exported_at)));

/**
 * 「わが家計」の合計。変換と同じ間違いをしても気づけるように、変換した行を使わず、
 * 取り出したものから直接計算する。
 */
export function oldTotals(
  old: OldExport,
  settings: Settings,
  categoryIds: ReadonlyMap<string, string>,
): Totals {
  const totals: Totals = new Map();
  const addRecord = (
    month: string,
    record: { type: string; category_id: string; amount_minor: number },
    parts: { member_id: string | null; amount_minor: number }[],
  ) => {
    const key = `${month}|${record.type}|${categoryIds.get(record.category_id)}`;
    add(totals, `${key}|all`, record.amount_minor);
    for (const { member_id, amount_minor } of parts) {
      add(totals, `${key}|${settings.members[member_id ?? ""]}`, amount_minor);
    }
  };

  const shares = Map.groupBy(
    old.transaction_allocations,
    ({ transaction_id }) => transaction_id,
  );
  for (const record of old.transactions) {
    if (record.group_id !== settings.oldGroupId) continue;
    addRecord(
      record.transaction_date.slice(0, 7),
      record,
      record.type === "income"
        ? [{ ...record, member_id: record.recipient_member_id }]
        : (shares.get(record.id) ?? []),
    );
  }

  const lastMonth = lastMonthOf(old);
  for (const cost of old.recurring_transactions) {
    if (cost.group_id !== settings.oldGroupId || cost.type === "income") {
      continue;
    }
    const end = cost.end_month?.slice(0, 7) ?? lastMonth;
    for (
      let month = cost.start_month.slice(0, 7);
      month <= end && month <= lastMonth;
      month = addMonths(month, 1)
    ) {
      addRecord(
        month,
        cost,
        old.recurring_transaction_allocations.filter(
          ({ recurring_transaction_id }) =>
            recurring_transaction_id === cost.id,
        ),
      );
    }
  }
  return totals;
}

/** LifeLogに入った、「わが家計」の記録の合計。固定費は、LifeLogの画面と同じ計算にする。 */
export function lifeLogTotals(
  db: DatabaseSync,
  old: OldExport,
  settings: Settings,
): Totals {
  const totals: Totals = new Map();
  const isTarget = ({ id }: { id: string }) => oldIds.has(id);
  const oldIds = new Set(
    [...old.transactions, ...old.recurring_transactions]
      .filter(({ group_id }) => group_id === settings.oldGroupId)
      .map(({ id }) => id),
  );
  const sharesIn = (table: string, key: string) =>
    Map.groupBy(
      db
        .prepare(
          `SELECT ${key} AS recordId, member_id AS memberId, amount FROM ${table}`,
        )
        .all() as (Share & { recordId: string })[],
      ({ recordId }) => recordId,
    );
  const addEntry = (
    entry: Parameters<typeof amountFor>[0] & { date: string },
    categoryId: string,
  ) => {
    const key = `${toYearMonth(entry.date)}|${entry.kind}|${categoryId}`;
    add(totals, `${key}|all`, amountFor(entry));
    for (const memberId of Object.values(settings.members)) {
      add(totals, `${key}|${memberId}`, amountFor(entry, memberId));
    }
  };

  const transactions = db
    .prepare(
      `SELECT id, kind, member_id AS memberId, category_id AS categoryId, amount, date
       FROM transactions`,
    )
    .all() as {
    id: string;
    kind: "expense" | "income";
    memberId: string | null;
    categoryId: string;
    amount: number;
    date: string;
  }[];
  const transactionShares = sharesIn("transaction_shares", "transaction_id");
  for (const record of transactions.filter(isTarget)) {
    addEntry(
      { ...record, shares: transactionShares.get(record.id) ?? [] },
      record.categoryId,
    );
  }

  const costShares = sharesIn("fixed_cost_shares", "revision_id");
  const revisions = db
    .prepare(
      `SELECT id, fixed_cost_id AS costId, effective_month AS effectiveMonth, amount,
         category_id AS categoryId, split_method AS splitMethod, day_of_month AS dayOfMonth
       FROM fixed_cost_revisions ORDER BY effective_month`,
    )
    .all() as (Omit<FixedCost["revisions"][number], "category" | "shares"> & {
    id: string;
    costId: string;
    categoryId: string;
  })[];
  const costs = (
    db
      .prepare(
        "SELECT id, name, end_month AS endMonth, version FROM fixed_costs",
      )
      .all() as Omit<FixedCost, "revisions">[]
  )
    .filter(isTarget)
    .map((cost) => ({
      ...cost,
      revisions: revisions
        .filter(({ costId }) => costId === cost.id)
        .map(({ id, categoryId, ...revision }) => ({
          ...revision,
          // 合計には、カテゴリの番号だけを使う。
          category: { id: categoryId, name: "", color: "slate" as const },
          shares: costShares.get(id) ?? [],
        })),
    }));
  const starts = costs.flatMap(({ revisions: [first] }) =>
    first ? [first.effectiveMonth] : [],
  );
  const [firstMonth] = starts.toSorted();
  if (firstMonth) {
    const range = { from: `${firstMonth}-01`, to: `${lastMonthOf(old)}-31` };
    for (const entry of fixedCostEntries(costs, range)) {
      addEntry(entry, entry.category.id);
    }
  }
  return totals;
}

/** 件数か金額が違うキー。片方にしかないものも含む。 */
export function differences(expected: Totals, actual: Totals): string[] {
  return [...new Set([...expected.keys(), ...actual.keys()])].filter((key) => {
    const a = expected.get(key);
    const b = actual.get(key);
    return a?.count !== b?.count || a?.amount !== b?.amount;
  });
}

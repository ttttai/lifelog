import type { Budget } from "@lifelog/domain";
import { and, asc, eq, gt, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { withDbErrorLog } from "../../../shared/infrastructure/log-db-error";
import {
  budgetItems,
  budgets,
  categories,
} from "../../../shared/infrastructure/schema";
import type { BudgetRepository } from "../application/budget-repository";

const FAILED = "予算の読み書きに失敗しました";

export function createD1BudgetRepository(db: D1Database): BudgetRepository {
  const orm = drizzle(db);

  const selects = (groupId: string, month?: string) =>
    [
      orm
        .select({ month: budgets.month, buffer: budgets.buffer })
        .from(budgets)
        .where(
          and(
            eq(budgets.groupId, groupId),
            month === undefined ? undefined : eq(budgets.month, month),
          ),
        )
        .orderBy(asc(budgets.month)),
      orm
        .select({
          month: budgetItems.month,
          amount: budgetItems.amount,
          id: categories.id,
          name: categories.name,
          color: categories.color,
        })
        .from(budgetItems)
        .innerJoin(
          categories,
          and(
            eq(categories.groupId, budgetItems.groupId),
            eq(categories.id, budgetItems.categoryId),
          ),
        )
        .where(
          and(
            eq(budgetItems.groupId, groupId),
            month === undefined ? undefined : eq(budgetItems.month, month),
          ),
        )
        .orderBy(asc(categories.sortOrder), asc(categories.id)),
    ] as const;
  type Rows<Index extends 0 | 1> = Awaited<ReturnType<typeof selects>[Index]>;
  const toBudgets = (months: Rows<0>, items: Rows<1>): Budget[] => {
    const byMonth = Map.groupBy(items, ({ month }) => month);
    return months.map(({ month, buffer }) => ({
      month,
      buffer,
      items: (byMonth.get(month) ?? []).map(({ id, name, color, amount }) => ({
        category: { id, name, color },
        amount,
      })),
    }));
  };

  return {
    list: ({ groupId }) =>
      withDbErrorLog(FAILED, async () =>
        toBudgets(...(await orm.batch(selects(groupId)))),
      ),
    save: ({ groupId }, month, { buffer, items }) =>
      withDbErrorLog(FAILED, async () => {
        // D1は1つの文に渡せる値が100個までなので、カテゴリはJSONで1つにまとめる。
        const sent = JSON.stringify(items);
        // 送られたカテゴリのうち、グループの支出のもの。
        const known = sql`FROM json_each(${sent}) AS sent JOIN categories AS category ON category.id = sent.value ->> 'categoryId' AND category.group_id = ${groupId} AND category.kind = 'expense'`;
        // 4つの書き込みを同じ条件にそろえ、片方だけ変わらないようにする。
        const writable = sql`(SELECT count(*) ${known}) = json_array_length(${sent})`;
        const [saved, , , , ...rows] = await orm.batch([
          orm
            .insert(budgets)
            // 値の順番は、テーブルの定義にそろえる。
            .select(
              sql`SELECT ${groupId}, ${month}, ${buffer} WHERE ${writable}`,
            )
            .onConflictDoUpdate({
              target: [budgets.groupId, budgets.month],
              set: { buffer },
            })
            .returning({ month: budgets.month }),
          // カテゴリごとの予算は、外部キーのON DELETE CASCADEで一緒に消える。
          orm
            .delete(budgets)
            .where(
              and(
                eq(budgets.groupId, groupId),
                gt(budgets.month, month),
                writable,
              ),
            ),
          orm
            .delete(budgetItems)
            .where(
              and(
                eq(budgetItems.groupId, groupId),
                eq(budgetItems.month, month),
                writable,
              ),
            ),
          orm
            .insert(budgetItems)
            .select(
              sql`SELECT ${groupId}, ${month}, category.id, category.kind, sent.value ->> 'amount' ${known} WHERE ${writable}`,
            ),
          ...selects(groupId, month),
        ]);
        return saved.length > 0 ? toBudgets(...rows)[0] : undefined;
      }),
  };
}

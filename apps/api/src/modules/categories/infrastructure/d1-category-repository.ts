import { CATEGORY_MAX_COUNT, type CategoryKind } from "@lifelog/domain";
import {
  and,
  asc,
  between,
  count,
  countDistinct,
  eq,
  exists,
  isNull,
  ne,
  notExists,
  sql,
} from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { alias } from "drizzle-orm/sqlite-core";
import type { Clock } from "../../../shared/application/clock";
import type { IdGenerator } from "../../../shared/application/id-generator";
import { withDbErrorLog } from "../../../shared/infrastructure/log-db-error";
import {
  categories,
  events,
  fixedCostRevisions,
  transactions,
} from "../../../shared/infrastructure/schema";
import type { CategoryRepository } from "../application/category-repository";

const FAILED = "カテゴリの読み書きに失敗しました";

const columns = {
  id: categories.id,
  kind: categories.kind,
  name: categories.name,
  color: categories.color,
  hidden: sql`${categories.hiddenAt} IS NOT NULL`.mapWith(Boolean).as("hidden"),
};

export function createD1CategoryRepository(
  db: D1Database,
  deps: { clock: Clock; ids: IdGenerator },
): CategoryRepository {
  const orm = drizzle(db);
  const byId = (groupId: string, categoryId: string) =>
    and(eq(categories.groupId, groupId), eq(categories.id, categoryId));
  const ofKind = (groupId: string, kind: CategoryKind) =>
    and(eq(categories.groupId, groupId), eq(categories.kind, kind));
  const selectInOrder = (groupId: string, kind: CategoryKind) =>
    orm
      .select(columns)
      .from(categories)
      .where(ofKind(groupId, kind))
      .orderBy(asc(categories.sortOrder), asc(categories.id));

  // カテゴリを使っている行。
  const usedIn = (
    table: typeof events | typeof transactions | typeof fixedCostRevisions,
    groupId: string,
    categoryId: string,
  ) => and(eq(table.groupId, groupId), eq(table.categoryId, categoryId));
  // 移せるかはdomainのcanMoveRecordsで確かめてある。その後に変わっていたら移さない。
  const source = alias(categories, "source");
  const canMoveTo = (groupId: string, categoryId: string, moveTo: string) =>
    exists(
      orm
        .select({ id: categories.id })
        .from(categories)
        .innerJoin(
          source,
          and(
            eq(source.groupId, categories.groupId),
            eq(source.kind, categories.kind),
          ),
        )
        .where(
          and(
            byId(groupId, moveTo),
            isNull(categories.hiddenAt),
            eq(source.id, categoryId),
            ne(source.id, categories.id),
          ),
        ),
    );

  return {
    list: (access, kind) =>
      withDbErrorLog(FAILED, () => selectInOrder(access.groupId, kind)),
    find: (access, categoryId) =>
      withDbErrorLog(FAILED, () =>
        orm
          .select(columns)
          .from(categories)
          .where(byId(access.groupId, categoryId))
          .get(),
      ),
    create: (access, { kind, name, color }) =>
      withDbErrorLog(FAILED, () =>
        // 件数の確認、並び順の計算、追加を1つの文にして、間に変わらないようにする。
        orm
          .insert(categories)
          .select(
            orm
              // 項目の順番がテーブルの定義と違うと、Drizzleがエラーにする。
              .select({
                id: sql`${deps.ids.next()}`.as("id"),
                groupId: sql`${access.groupId}`.as("group_id"),
                kind: sql`${kind}`.as("kind"),
                name: sql`${name}`.as("name"),
                color: sql`${color}`.as("color"),
                sortOrder:
                  sql`coalesce(max(${categories.sortOrder}), -1) + 1`.as(
                    "sort_order",
                  ),
                hiddenAt: sql`NULL`.as("hidden_at"),
              })
              .from(categories)
              .where(ofKind(access.groupId, kind))
              .having(sql`count(*) < ${CATEGORY_MAX_COUNT}`),
          )
          .returning(columns)
          .get(),
      ),
    update: (access, categoryId, { name, color }) =>
      withDbErrorLog(FAILED, () =>
        orm
          .update(categories)
          .set({ name, color })
          .where(byId(access.groupId, categoryId))
          .returning(columns)
          .get(),
      ),
    setHidden: (access, categoryId, hidden) =>
      withDbErrorLog(FAILED, () => {
        const now = deps.clock.now().toISOString();
        return orm
          .update(categories)
          .set({
            hiddenAt: hidden
              ? sql`coalesce(${categories.hiddenAt}, ${now})`
              : null,
          })
          .where(byId(access.groupId, categoryId))
          .returning(columns)
          .get();
      }),
    reorder: (access, kind, categoryIds) =>
      withDbErrorLog(FAILED, async () => {
        // D1は1つの文に渡せる値が100個までなので、並びはJSONで1つにまとめる。
        const order = JSON.stringify(categoryIds);
        const [updated, current] = await orm.batch([
          orm
            .update(categories)
            .set({
              sortOrder: sql`(SELECT key FROM json_each(${order}) WHERE value = ${categories.id})`,
            })
            .where(
              and(
                ofKind(access.groupId, kind),
                // 件数が同じで、今あるものがすべて入っていれば、余分も重なりもない。
                sql`(SELECT count(*) FROM categories WHERE group_id = ${access.groupId} AND kind = ${kind}) = json_array_length(${order})`,
                sql`NOT EXISTS (SELECT 1 FROM categories WHERE group_id = ${access.groupId} AND kind = ${kind} AND id NOT IN (SELECT value FROM json_each(${order})))`,
              ),
            )
            .returning({ id: categories.id }),
          selectInOrder(access.groupId, kind),
        ]);
        // 変えた件数だけでは、空の並びを断ったことがわからない。
        return updated.length === categoryIds.length &&
          current.length === categoryIds.length
          ? current
          : undefined;
      }),
    countUsesByCategory: ({ groupId }, kind, { from, to }) =>
      withDbErrorLog(FAILED, async () => {
        const rows = await orm
          .select({ categoryId: transactions.categoryId, count: count() })
          .from(transactions)
          .where(
            and(
              eq(transactions.groupId, groupId),
              eq(transactions.kind, kind),
              between(transactions.date, from, to),
            ),
          )
          .groupBy(transactions.categoryId);
        return new Map(rows.map((row) => [row.categoryId, row.count]));
      }),
    countUses: ({ groupId }, categoryId) =>
      withDbErrorLog(FAILED, async () => {
        const [found, [event], [transaction], [fixedCost]] = await orm.batch([
          orm
            .select({ id: categories.id })
            .from(categories)
            .where(byId(groupId, categoryId)),
          orm
            .select({ count: count() })
            .from(events)
            .where(usedIn(events, groupId, categoryId)),
          orm
            .select({ count: count() })
            .from(transactions)
            .where(usedIn(transactions, groupId, categoryId)),
          orm
            .select({ count: countDistinct(fixedCostRevisions.fixedCostId) })
            .from(fixedCostRevisions)
            .where(usedIn(fixedCostRevisions, groupId, categoryId)),
        ]);
        if (found.length === 0) return undefined;
        return {
          // カテゴリの種類は1つなので、どちらかは0になる。
          records: (event?.count ?? 0) + (transaction?.count ?? 0),
          fixedCosts: fixedCost?.count ?? 0,
        };
      }),
    delete: ({ groupId }, categoryId, moveTo) =>
      withDbErrorLog(FAILED, async () => {
        // 編集中の記録は、保存するときに付いているカテゴリを確かめるので、versionは増やさない。
        const moves =
          moveTo === undefined
            ? []
            : moveTo === null
              ? [
                  orm
                    .update(events)
                    .set({ categoryId: null })
                    .where(usedIn(events, groupId, categoryId)),
                ]
              : [events, transactions, fixedCostRevisions].map((table) =>
                  orm
                    .update(table)
                    .set({ categoryId: moveTo })
                    .where(
                      and(
                        usedIn(table, groupId, categoryId),
                        canMoveTo(groupId, categoryId, moveTo),
                      ),
                    ),
                );
        const unused = [events, transactions, fixedCostRevisions].map((table) =>
          notExists(
            orm
              .select({ id: table.id })
              .from(table)
              .where(usedIn(table, groupId, categoryId)),
          ),
        );
        // 移してから消すまでを1回にまとめ、片方だけ終わったり、間に記録が増えたりしないようにする。
        const remove = [
          orm
            .delete(categories)
            .where(and(byId(groupId, categoryId), ...unused))
            .returning({ id: categories.id }),
          orm
            .select({ id: categories.id })
            .from(categories)
            .where(byId(groupId, categoryId)),
        ] as const;
        const [first, ...rest] = moves;
        const results = first
          ? (await orm.batch([first, ...rest, ...remove])).slice(-2)
          : await orm.batch(remove);
        const [deleted = [], left = []] = results as { id: string }[][];
        if (deleted.length > 0) return "deleted";
        return left.length > 0 ? "in_use" : "not_found";
      }),
  };
}

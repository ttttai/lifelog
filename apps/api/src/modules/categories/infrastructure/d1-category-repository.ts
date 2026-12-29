import { CATEGORY_MAX_COUNT, type CategoryKind } from "@lifelog/domain";
import { and, asc, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { Clock } from "../../../shared/application/clock";
import type { IdGenerator } from "../../../shared/application/id-generator";
import { withDbErrorLog } from "../../../shared/infrastructure/log-db-error";
import { categories } from "../../../shared/infrastructure/schema";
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

  return {
    list: (access, kind) =>
      withDbErrorLog(FAILED, () => selectInOrder(access.groupId, kind)),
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
  };
}

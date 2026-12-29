import type {
  FixedCost,
  FixedCostRevision,
  RevisionContent,
  Share,
} from "@lifelog/domain";
import {
  and,
  asc,
  eq,
  exists,
  gte,
  notExists,
  type SQL,
  sql,
} from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { IdGenerator } from "../../../shared/application/id-generator";
import {
  memberInGroup,
  selectableCategory,
} from "../../../shared/infrastructure/group-references";
import { withDbErrorLog } from "../../../shared/infrastructure/log-db-error";
import {
  isIdInOtherGroup,
  recordWithId,
} from "../../../shared/infrastructure/record-id";
import {
  categories,
  fixedCostRevisions,
  fixedCostShares,
  fixedCosts,
  memberships,
} from "../../../shared/infrastructure/schema";
import type { FixedCostRepository } from "../application/fixed-cost-repository";

const FAILED = "固定費の読み書きに失敗しました";

type CostRow = Omit<FixedCost, "revisions">;
type RevisionRow = Omit<FixedCostRevision, "shares"> & {
  id: string;
  fixedCostId: string;
};
type ShareRow = Share & { revisionId: string };

function toFixedCosts(
  costs: CostRow[],
  revisionRows: RevisionRow[],
  shareRows: ShareRow[],
): FixedCost[] {
  const revisionsById = Map.groupBy(revisionRows, (row) => row.fixedCostId);
  const sharesById = Map.groupBy(shareRows, (row) => row.revisionId);
  return costs.map((cost) => ({
    ...cost,
    revisions: (revisionsById.get(cost.id) ?? []).map(
      ({ id, fixedCostId: _, ...revision }) => ({
        ...revision,
        shares: (sharesById.get(id) ?? []).map(({ memberId, amount }) => ({
          memberId,
          amount,
        })),
      }),
    ),
  }));
}

export function createD1FixedCostRepository(
  db: D1Database,
  deps: { ids: IdGenerator },
): FixedCostRepository {
  const orm = drizzle(db);
  const byId = (groupId: string, fixedCostId: string) =>
    and(eq(fixedCosts.groupId, groupId), eq(fixedCosts.id, fixedCostId));

  // 3つを1つのbatchで読み、間にほかの書き込みが入らないようにする。
  // 固定費の数が増えても、問い合わせの数は変わらない。
  const selects = (groupId: string, fixedCostId?: string) => {
    const ofRevision = and(
      eq(fixedCostRevisions.groupId, groupId),
      fixedCostId === undefined
        ? undefined
        : eq(fixedCostRevisions.fixedCostId, fixedCostId),
    );
    return [
      orm
        .select({
          id: fixedCosts.id,
          name: fixedCosts.name,
          endMonth: fixedCosts.endMonth,
          version: fixedCosts.version,
        })
        .from(fixedCosts)
        .where(
          fixedCostId === undefined
            ? eq(fixedCosts.groupId, groupId)
            : byId(groupId, fixedCostId),
        )
        .orderBy(asc(fixedCosts.name), asc(fixedCosts.id)),
      orm
        .select({
          id: fixedCostRevisions.id,
          fixedCostId: fixedCostRevisions.fixedCostId,
          effectiveMonth: fixedCostRevisions.effectiveMonth,
          amount: fixedCostRevisions.amount,
          memberId: fixedCostRevisions.memberId,
          splitMethod: fixedCostRevisions.splitMethod,
          dayOfMonth: fixedCostRevisions.dayOfMonth,
          // batchの結果は列の名前で取り出すので、categoriesのidは選ばない。
          category: {
            id: fixedCostRevisions.categoryId,
            name: categories.name,
            color: categories.color,
          },
        })
        .from(fixedCostRevisions)
        .innerJoin(
          categories,
          and(
            eq(categories.groupId, fixedCostRevisions.groupId),
            eq(categories.id, fixedCostRevisions.categoryId),
          ),
        )
        .where(ofRevision)
        .orderBy(asc(fixedCostRevisions.effectiveMonth)),
      orm
        .select({
          revisionId: fixedCostShares.revisionId,
          memberId: fixedCostShares.memberId,
          amount: fixedCostShares.amount,
        })
        .from(fixedCostShares)
        .innerJoin(
          fixedCostRevisions,
          and(
            eq(fixedCostRevisions.groupId, fixedCostShares.groupId),
            eq(fixedCostRevisions.id, fixedCostShares.revisionId),
          ),
        )
        .innerJoin(
          memberships,
          and(
            eq(memberships.groupId, fixedCostShares.groupId),
            eq(memberships.id, fixedCostShares.memberId),
          ),
        )
        .where(ofRevision)
        .orderBy(asc(memberships.createdAt), asc(memberships.id)),
    ] as const;
  };

  // whereに合う固定費があるときだけ、内容と負担額を足す。
  const insertRevision = (
    groupId: string,
    fixedCostId: string,
    revision: RevisionContent,
    where: SQL | undefined,
  ) => {
    const id = deps.ids.next();
    return [
      orm.insert(fixedCostRevisions).select(
        orm
          // 項目の順番がテーブルの定義と違うと、Drizzleがエラーにする。
          .select({
            id: sql`${id}`.as("id"),
            groupId: sql`${groupId}`.as("group_id"),
            fixedCostId: sql`${fixedCostId}`.as("fixed_cost_id"),
            effectiveMonth: sql`${revision.effectiveMonth}`.as(
              "effective_month",
            ),
            amount: sql`${revision.amount}`.as("amount"),
            categoryId: sql`${revision.categoryId}`.as("category_id"),
            categoryKind: sql`'expense'`.as("category_kind"),
            memberId: sql`${revision.memberId}`.as("member_id"),
            splitMethod: sql`${revision.splitMethod}`.as("split_method"),
            dayOfMonth: sql`${revision.dayOfMonth}`.as("day_of_month"),
          })
          .from(sql`(SELECT 1)`)
          .where(exists(orm.select().from(fixedCosts).where(where))),
      ),
      orm.insert(fixedCostShares).select(
        orm
          .select({
            groupId: sql`${groupId}`.as("group_id"),
            revisionId: sql`${id}`.as("revision_id"),
            memberId: sql`value ->> 'memberId'`.as("member_id"),
            amount: sql`value ->> 'amount'`.as("amount"),
          })
          .from(sql`json_each(${JSON.stringify(revision.shares)})`)
          // 内容を足せたときだけ、負担額も足す。
          .where(
            exists(
              orm
                .select()
                .from(fixedCostRevisions)
                .where(eq(fixedCostRevisions.id, id)),
            ),
          ),
      ),
    ] as const;
  };

  return {
    list: (access) =>
      withDbErrorLog(FAILED, async () =>
        toFixedCosts(...(await orm.batch(selects(access.groupId)))),
      ),
    find: (access, fixedCostId) =>
      withDbErrorLog(FAILED, async () => {
        const rows = await orm.batch(selects(access.groupId, fixedCostId));
        return toFixedCosts(...rows)[0];
      }),
    create: (access, fixedCostId, { name, revision }) =>
      withDbErrorLog(FAILED, async () => {
        const { groupId } = access;
        // 前からある固定費には必ず履歴があるので、いま作ったものだけに足せる。
        const justCreated = and(
          byId(groupId, fixedCostId),
          notExists(
            orm
              .select()
              .from(fixedCostRevisions)
              .where(eq(fixedCostRevisions.fixedCostId, fixedCostId)),
          ),
        );
        const [inserted, , , ...rows] = await orm.batch([
          orm
            .insert(fixedCosts)
            .select(
              orm
                .select({
                  id: sql`${fixedCostId}`.as("id"),
                  groupId: sql`${groupId}`.as("group_id"),
                  name: sql`${name}`.as("name"),
                  endMonth: sql`NULL`.as("end_month"),
                  version: sql`1`.as("version"),
                })
                .from(sql`(SELECT 1)`)
                // 書き込みと同じ文に入れて、確認した後に変わらないようにする。
                .where(
                  and(
                    notExists(recordWithId(orm, fixedCosts, fixedCostId)),
                    exists(memberInGroup(orm, groupId, revision.memberId)),
                    exists(
                      selectableCategory(
                        orm,
                        groupId,
                        "expense",
                        revision.categoryId,
                      ),
                    ),
                  ),
                ),
            )
            .returning({ id: fixedCosts.id }),
          ...insertRevision(groupId, fixedCostId, revision, justCreated),
          ...selects(groupId, fixedCostId),
        ]);
        return inserted.length > 0 ? toFixedCosts(...rows)[0] : undefined;
      }),
    isIdTaken: (access, fixedCostId) =>
      withDbErrorLog(FAILED, () =>
        isIdInOtherGroup(orm, fixedCosts, fixedCostId, access.groupId),
      ),
    update: (
      access,
      fixedCostId,
      version,
      { name, revision, keepsCategory, replacesAll },
    ) =>
      withDbErrorLog(FAILED, async () => {
        const { groupId } = access;
        const sameVersion = and(
          byId(groupId, fixedCostId),
          eq(fixedCosts.version, version),
        );
        const updateCost = (where: SQL | undefined) =>
          orm
            .update(fixedCosts)
            .set({ name, version: sql`${fixedCosts.version} + 1` })
            .where(where)
            .returning({ id: fixedCosts.id });

        if (revision === null) {
          const [updated, ...rows] = await orm.batch([
            updateCost(sameVersion),
            ...selects(groupId, fixedCostId),
          ]);
          return updated.length > 0 ? toFixedCosts(...rows)[0] : undefined;
        }

        // カテゴリが付いているかを履歴から調べると、履歴を消した後の文で条件が変わる。
        // 呼ぶ側がversionと一緒に確かめた結果を使う。
        const writable = and(
          sameVersion,
          exists(memberInGroup(orm, groupId, revision.memberId)),
          keepsCategory
            ? undefined
            : exists(
                selectableCategory(
                  orm,
                  groupId,
                  "expense",
                  revision.categoryId,
                ),
              ),
        );
        // 4つの書き込みを同じ条件にそろえる。固定費を先に変えるとversionが合わなくなる
        // ので、履歴を先に入れ替える。
        const [, , , updated, ...rows] = await orm.batch([
          // 負担額は、外部キーのON DELETE CASCADEで一緒に消える。
          orm
            .delete(fixedCostRevisions)
            .where(
              and(
                eq(fixedCostRevisions.groupId, groupId),
                eq(fixedCostRevisions.fixedCostId, fixedCostId),
                replacesAll
                  ? undefined
                  : gte(
                      fixedCostRevisions.effectiveMonth,
                      revision.effectiveMonth,
                    ),
                exists(orm.select().from(fixedCosts).where(writable)),
              ),
            ),
          ...insertRevision(groupId, fixedCostId, revision, writable),
          updateCost(writable),
          ...selects(groupId, fixedCostId),
        ]);
        return updated.length > 0 ? toFixedCosts(...rows)[0] : undefined;
      }),
    setEndMonth: (access, fixedCostId, version, endMonth) =>
      withDbErrorLog(FAILED, async () => {
        const target = byId(access.groupId, fixedCostId);
        const [updated, ...rows] = await orm.batch([
          orm
            .update(fixedCosts)
            .set({ endMonth, version: sql`${fixedCosts.version} + 1` })
            .where(and(target, eq(fixedCosts.version, version)))
            .returning({ id: fixedCosts.id }),
          ...selects(access.groupId, fixedCostId),
        ]);
        return updated.length > 0 ? toFixedCosts(...rows)[0] : undefined;
      }),
    delete: (access, fixedCostId) =>
      withDbErrorLog(FAILED, async () => {
        // 変更の履歴と負担額は、外部キーのON DELETE CASCADEで一緒に消える。
        const deleted = await orm
          .delete(fixedCosts)
          .where(byId(access.groupId, fixedCostId))
          .returning({ id: fixedCosts.id });
        return deleted.length > 0;
      }),
  };
}

import { and, asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { Clock } from "../../../shared/application/clock";
import type { IdGenerator } from "../../../shared/application/id-generator";
import { withDbErrorLog } from "../../../shared/infrastructure/log-db-error";
import { groups, memberships } from "../../../shared/infrastructure/schema";
import type { GroupRepository } from "../application/group-repository";

const FAILED = "グループの読み書きに失敗しました";

export function createD1GroupRepository(
  db: D1Database,
  deps: { clock: Clock; ids: IdGenerator },
): GroupRepository {
  const orm = drizzle(db);
  return {
    create: ({ userId, name, displayName, color, categories }) =>
      withDbErrorLog(FAILED, async () => {
        const groupId = deps.ids.next();
        const now = deps.clock.now().toISOString();
        // 1人1グループはDBの制約にないので、追加と同じトランザクションで確かめる。
        // メンバーとカテゴリは、最初の文でグループを作れたときだけ入る。
        const [, joined] = await db.batch([
          db
            .prepare(
              "INSERT INTO groups (id, name, created_at) SELECT ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM memberships WHERE user_id = ?)",
            )
            .bind(groupId, name, now, userId),
          db
            .prepare(
              "INSERT INTO memberships (id, group_id, user_id, display_name, color, created_at) SELECT ?, id, ?, ?, ?, ? FROM groups WHERE id = ?",
            )
            .bind(deps.ids.next(), userId, displayName, color, now, groupId),
          db
            .prepare(
              "INSERT INTO categories (id, group_id, kind, name, color, sort_order) SELECT value ->> 'id', groups.id, value ->> 'kind', value ->> 'name', value ->> 'color', row_number() OVER (PARTITION BY value ->> 'kind' ORDER BY key) - 1 FROM groups, json_each(?) WHERE groups.id = ?",
            )
            .bind(
              JSON.stringify(
                categories.map((each) => ({ ...each, id: deps.ids.next() })),
              ),
              groupId,
            ),
        ]);
        return joined?.meta.changes === 1 ? { groupId } : undefined;
      }),
    renameMember: (access, displayName) =>
      withDbErrorLog(FAILED, async () => {
        await orm
          .update(memberships)
          .set({ displayName })
          .where(
            and(
              eq(memberships.groupId, access.groupId),
              eq(memberships.id, access.memberId),
            ),
          );
      }),
    rename: (access, name) =>
      withDbErrorLog(FAILED, async () => {
        await orm
          .update(groups)
          .set({ name })
          .where(eq(groups.id, access.groupId));
      }),
    find: (access) =>
      withDbErrorLog(FAILED, async () => {
        const rows = await orm
          .select({
            id: groups.id,
            name: groups.name,
            memberId: memberships.id,
            displayName: memberships.displayName,
            color: memberships.color,
          })
          .from(groups)
          .innerJoin(memberships, eq(memberships.groupId, groups.id))
          .where(eq(groups.id, access.groupId))
          .orderBy(asc(memberships.createdAt), asc(memberships.id));
        const [first] = rows;
        return (
          first && {
            id: first.id,
            name: first.name,
            members: rows.map(({ memberId, displayName, color }) => ({
              id: memberId,
              displayName,
              color,
            })),
          }
        );
      }),
  };
}

import { and, asc, eq, isNotNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { withDbErrorLog } from "../../../shared/infrastructure/log-db-error";
import { lineLinks } from "../../../shared/infrastructure/schema";
import type {
  LineLink,
  LineLinkRepository,
} from "../application/line-link-repository";

const FAILED = "LINEとのつながりの読み書きに失敗しました";

const columns = {
  groupId: lineLinks.groupId,
  userId: lineLinks.userId,
  // つながっている行だけを読むので、nullにならない。
  lineGroupId: sql<string>`${lineLinks.lineGroupId}`,
  appUrl: lineLinks.appUrl,
};

export function createD1LineLinkRepository(db: D1Database): LineLinkRepository {
  const orm = drizzle(db);
  const connected = isNotNull(lineLinks.lineGroupId);
  return {
    find: (access) =>
      withDbErrorLog(FAILED, () =>
        orm
          .select(columns)
          .from(lineLinks)
          .where(and(eq(lineLinks.groupId, access.groupId), connected))
          .get(),
      ),
    saveCode: (access, { codeHash, expiresAt, appUrl }) =>
      withDbErrorLog(FAILED, async () => {
        const values = {
          userId: access.userId,
          appUrl,
          codeHash,
          codeExpiresAt: expiresAt.toISOString(),
        };
        await orm
          .insert(lineLinks)
          .values({ groupId: access.groupId, ...values })
          .onConflictDoUpdate({ target: lineLinks.groupId, set: values });
      }),
    delete: (access) =>
      withDbErrorLog(FAILED, async () => {
        await orm
          .delete(lineLinks)
          .where(eq(lineLinks.groupId, access.groupId));
      }),
    connect: ({ codeHash, lineGroupId, now }) =>
      withDbErrorLog(FAILED, async () => {
        const at = now.toISOString();
        const [, updated] = await db.batch([
          // LINEのグループは1つにしかつなげないので、先に外す。
          db
            .prepare(
              `DELETE FROM line_links WHERE line_group_id = ? AND code_hash IS NOT ?
                AND EXISTS (SELECT 1 FROM line_links WHERE code_hash = ? AND code_expires_at > ?)`,
            )
            .bind(lineGroupId, codeHash, codeHash, at),
          db
            .prepare(
              "UPDATE line_links SET line_group_id = ?, code_hash = NULL, code_expires_at = NULL WHERE code_hash = ? AND code_expires_at > ?",
            )
            .bind(lineGroupId, codeHash, at),
        ]);
        return updated?.meta.changes === 1;
      }),
    deleteByLineGroup: (lineGroupId) =>
      withDbErrorLog(FAILED, async () => {
        await orm
          .delete(lineLinks)
          .where(eq(lineLinks.lineGroupId, lineGroupId));
      }),
    listConnected: (): Promise<LineLink[]> =>
      withDbErrorLog(FAILED, () =>
        orm
          .select(columns)
          .from(lineLinks)
          .where(connected)
          .orderBy(asc(lineLinks.groupId))
          .all(),
      ),
  };
}

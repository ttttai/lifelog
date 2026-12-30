import { MAX_GROUP_MEMBERS } from "@lifelog/domain";
import { asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { IdGenerator } from "../../../shared/application/id-generator";
import { withDbErrorLog } from "../../../shared/infrastructure/log-db-error";
import {
  groups,
  invitations,
  memberships,
} from "../../../shared/infrastructure/schema";
import type { InvitationRepository } from "../application/invitation-repository";

const FAILED = "招待の読み書きに失敗しました";

const HAS_ROOM = "(SELECT count(*) FROM memberships WHERE group_id = ?) < ?";

const toDate = (value: string | null) => (value ? new Date(value) : null);

export function createD1InvitationRepository(
  db: D1Database,
  deps: { ids: IdGenerator },
): InvitationRepository {
  const orm = drizzle(db);
  return {
    replace: (access, { tokenHash, expiresAt, now }) =>
      withDbErrorLog(FAILED, async () => {
        const { groupId } = access;
        const at = now.toISOString();
        const [, inserted] = await db.batch([
          db
            .prepare(
              `UPDATE invitations SET revoked_at = ? WHERE group_id = ? AND used_at IS NULL AND revoked_at IS NULL AND ${HAS_ROOM}`,
            )
            .bind(at, groupId, groupId, MAX_GROUP_MEMBERS),
          db
            .prepare(
              `INSERT INTO invitations (id, group_id, token_hash, expires_at, created_at) SELECT ?, ?, ?, ?, ? WHERE ${HAS_ROOM}`,
            )
            .bind(
              deps.ids.next(),
              groupId,
              tokenHash,
              expiresAt.toISOString(),
              at,
              groupId,
              MAX_GROUP_MEMBERS,
            ),
        ]);
        return inserted?.meta.changes === 1;
      }),
    find: (tokenHash) =>
      withDbErrorLog(FAILED, async () => {
        const rows = await orm
          .select({
            groupId: groups.id,
            groupName: groups.name,
            inviterName: memberships.displayName,
            expiresAt: invitations.expiresAt,
            usedAt: invitations.usedAt,
            revokedAt: invitations.revokedAt,
          })
          .from(invitations)
          .innerJoin(groups, eq(groups.id, invitations.groupId))
          .innerJoin(memberships, eq(memberships.groupId, invitations.groupId))
          .where(eq(invitations.tokenHash, tokenHash))
          .orderBy(asc(memberships.createdAt), asc(memberships.id));
        // 発行できるのは1人のときだけなので、招待した人は最初のメンバー。
        const [first] = rows;
        return (
          first && {
            groupId: first.groupId,
            groupName: first.groupName,
            inviterName: first.inviterName,
            memberCount: rows.length,
            expiresAt: new Date(first.expiresAt),
            usedAt: toDate(first.usedAt),
            revokedAt: toDate(first.revokedAt),
          }
        );
      }),
    join: ({ tokenHash, userId, displayName, color, now }) =>
      withDbErrorLog(FAILED, async () => {
        const memberId = deps.ids.next();
        const at = now.toISOString();
        // 同時に参加しても崩れないように、条件は追加と同じ文で確かめる。
        // リンクの条件はdomainのinvitationStatusと同じ。日時は同じ形式の文字列で比べる。
        // 使用済みにするのは、直前の文でメンバーを足せたときだけ。
        const [joined] = await db.batch([
          db
            .prepare(
              `INSERT INTO memberships (id, group_id, user_id, display_name, color, created_at)
              SELECT ?, i.group_id, ?, ?, ?, ? FROM invitations i
              WHERE i.token_hash = ?
                AND i.used_at IS NULL
                AND i.revoked_at IS NULL
                AND i.expires_at > ?
                AND (SELECT count(*) FROM memberships WHERE group_id = i.group_id) < ?
                AND NOT EXISTS (SELECT 1 FROM memberships WHERE user_id = ?)`,
            )
            .bind(
              memberId,
              userId,
              displayName,
              color,
              at,
              tokenHash,
              at,
              MAX_GROUP_MEMBERS,
              userId,
            ),
          db
            .prepare(
              "UPDATE invitations SET used_at = ? WHERE token_hash = ? AND EXISTS (SELECT 1 FROM memberships WHERE id = ?)",
            )
            .bind(at, tokenHash, memberId),
        ]);
        return joined?.meta.changes === 1;
      }),
  };
}

import { and, asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { MembershipLookup } from "../application/group-access";
import { withDbErrorLog } from "./log-db-error";
import { memberships } from "./schema";

const FAILED = "所属の読み取りに失敗しました";

export function createD1MembershipLookup(db: D1Database): MembershipLookup {
  const orm = drizzle(db);
  return {
    findMembership: (userId, groupId) =>
      withDbErrorLog(FAILED, () =>
        orm
          .select({ memberId: memberships.id })
          .from(memberships)
          .where(
            and(
              eq(memberships.userId, userId),
              eq(memberships.groupId, groupId),
            ),
          )
          .get(),
      ),
    findGroupId: (userId) =>
      withDbErrorLog(FAILED, async () => {
        const found = await orm
          .select({ groupId: memberships.groupId })
          .from(memberships)
          .where(eq(memberships.userId, userId))
          .orderBy(asc(memberships.createdAt))
          .get();
        return found?.groupId;
      }),
    findFirstUserId: (groupId) =>
      withDbErrorLog(FAILED, async () => {
        const found = await orm
          .select({ userId: memberships.userId })
          .from(memberships)
          .where(eq(memberships.groupId, groupId))
          .orderBy(asc(memberships.createdAt))
          .get();
        return found?.userId;
      }),
  };
}

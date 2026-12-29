import type { CategoryKind } from "@lifelog/domain";
import { and, eq, isNull } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { categories, memberships } from "./schema";

// 記録が指す相手を調べる問い合わせ。書き込みの条件にexistsで入れると、
// 確認した後に消えたり、非表示になったりしない。

export const memberInGroup = (
  orm: DrizzleD1Database,
  groupId: string,
  memberId: string,
) =>
  orm
    .select({ id: memberships.id })
    .from(memberships)
    .where(and(eq(memberships.groupId, groupId), eq(memberships.id, memberId)));

/** 新しく付けられるカテゴリ。非表示のものは入らない。 */
export const selectableCategory = (
  orm: DrizzleD1Database,
  groupId: string,
  kind: CategoryKind,
  categoryId: string,
) =>
  orm
    .select({ id: categories.id })
    .from(categories)
    .where(
      and(
        eq(categories.groupId, groupId),
        eq(categories.id, categoryId),
        eq(categories.kind, kind),
        isNull(categories.hiddenAt),
      ),
    );

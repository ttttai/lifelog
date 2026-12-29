import { eq } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import type { events, fixedCosts, todos, transactions } from "./schema";

type RecordTable =
  typeof events | typeof todos | typeof transactions | typeof fixedCosts;

/**
 * そのidの記録。idは画面が決めるので、ほかのグループのものもある。
 * 作成の条件にnotExistsで入れると、確認した後に同じidの記録ができない。
 */
export const recordWithId = (
  orm: DrizzleD1Database,
  table: RecordTable,
  id: string,
) => orm.select({ groupId: table.groupId }).from(table).where(eq(table.id, id));

export async function isIdInOtherGroup(
  orm: DrizzleD1Database,
  table: RecordTable,
  id: string,
  groupId: string,
): Promise<boolean> {
  const found = await recordWithId(orm, table, id).get();
  return found !== undefined && found.groupId !== groupId;
}

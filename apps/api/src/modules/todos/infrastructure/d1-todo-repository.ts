import type { TodoDraft } from "@lifelog/contract";
import {
  and,
  asc,
  between,
  desc,
  eq,
  exists,
  gt,
  isNotNull,
  isNull,
  lt,
  notExists,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { Clock } from "../../../shared/application/clock";
import { memberInGroup } from "../../../shared/infrastructure/group-references";
import { withDbErrorLog } from "../../../shared/infrastructure/log-db-error";
import {
  isIdInOtherGroup,
  recordWithId,
} from "../../../shared/infrastructure/record-id";
import { events, todos } from "../../../shared/infrastructure/schema";
import { anyIncludes } from "../../../shared/infrastructure/search-conditions";
import type { TodoRepository } from "../application/todo-repository";

const FAILED = "Todoの読み書きに失敗しました";

const columns = {
  id: todos.id,
  title: todos.title,
  dueDate: todos.dueDate,
  memberId: todos.memberId,
  eventId: todos.eventId,
  note: todos.note,
  version: todos.version,
  completedAt: todos.completedAt,
  // batchの結果は列の名前で取り出すので、Todoのtitleと重ならない名前にする。
  eventTitle: sql<string | null>`${events.title}`.as("event_title"),
};

// 締切なしは最後。
const byDueDate = [
  sql`${todos.dueDate} IS NULL`,
  asc(todos.dueDate),
  asc(todos.title),
  asc(todos.id),
];

export function createD1TodoRepository(
  db: D1Database,
  deps: { clock: Clock },
): TodoRepository {
  const orm = drizzle(db);
  const byId = (groupId: string, todoId: string) =>
    and(eq(todos.groupId, groupId), eq(todos.id, todoId));
  const select = (where: SQL | undefined) =>
    orm
      .select(columns)
      .from(todos)
      .leftJoin(
        events,
        and(eq(events.groupId, todos.groupId), eq(events.id, todos.eventId)),
      )
      .where(where);
  const event = (groupId: string, eventId: string) =>
    orm
      .select({ id: events.id })
      .from(events)
      .where(and(eq(events.groupId, groupId), eq(events.id, eventId)));
  // 書き込みと同じ文に入れて、確認した後に消えることがないようにする。
  const referencesExist = (groupId: string, draft: TodoDraft) =>
    and(
      draft.memberId === null
        ? undefined
        : exists(memberInGroup(orm, groupId, draft.memberId)),
      draft.eventId === null
        ? undefined
        : exists(event(groupId, draft.eventId)),
    );

  return {
    listOpen: (access) =>
      withDbErrorLog(FAILED, () =>
        select(
          and(eq(todos.groupId, access.groupId), isNull(todos.completedAt)),
        ).orderBy(...byDueDate),
      ),
    search: (access, text) =>
      withDbErrorLog(FAILED, () =>
        select(
          and(
            eq(todos.groupId, access.groupId),
            anyIncludes([todos.title, todos.note], text),
          ),
        ).orderBy(...byDueDate),
      ),
    listCompleted: (access, { after, limit }) =>
      withDbErrorLog(FAILED, () =>
        select(
          and(
            eq(todos.groupId, access.groupId),
            isNotNull(todos.completedAt),
            after &&
              or(
                lt(todos.completedAt, after.completedAt),
                and(
                  eq(todos.completedAt, after.completedAt),
                  gt(todos.id, after.id),
                ),
              ),
          ),
        )
          .orderBy(desc(todos.completedAt), asc(todos.id))
          .limit(limit),
      ),
    listDue: (access, { from, to }) =>
      withDbErrorLog(FAILED, () =>
        select(
          and(
            eq(todos.groupId, access.groupId),
            between(todos.dueDate, from, to),
          ),
        ).orderBy(...byDueDate),
      ),
    listByEvent: (access, eventId) =>
      withDbErrorLog(FAILED, async () => {
        const [found, linked] = await orm.batch([
          event(access.groupId, eventId),
          select(
            and(eq(todos.groupId, access.groupId), eq(todos.eventId, eventId)),
          ).orderBy(...byDueDate),
        ]);
        return found.length > 0 ? linked : undefined;
      }),
    find: (access, todoId) =>
      withDbErrorLog(FAILED, () => select(byId(access.groupId, todoId)).get()),
    create: (access, todoId, draft) =>
      withDbErrorLog(FAILED, async () => {
        const [inserted, created] = await orm.batch([
          orm
            .insert(todos)
            .select(
              orm
                // 項目の順番がテーブルの定義と違うと、Drizzleがエラーにする。
                .select({
                  id: sql`${todoId}`.as("id"),
                  groupId: sql`${access.groupId}`.as("group_id"),
                  eventId: sql`${draft.eventId}`.as("event_id"),
                  memberId: sql`${draft.memberId}`.as("member_id"),
                  title: sql`${draft.title}`.as("title"),
                  dueDate: sql`${draft.dueDate}`.as("due_date"),
                  note: sql`${draft.note}`.as("note"),
                  completedAt: sql`NULL`.as("completed_at"),
                  version: sql`1`.as("version"),
                })
                .from(sql`(SELECT 1)`)
                .where(
                  and(
                    notExists(recordWithId(orm, todos, todoId)),
                    referencesExist(access.groupId, draft),
                  ),
                ),
            )
            .returning({ id: todos.id }),
          select(byId(access.groupId, todoId)),
        ]);
        return inserted.length > 0 ? created[0] : undefined;
      }),
    isIdTaken: (access, todoId) =>
      withDbErrorLog(FAILED, () =>
        isIdInOtherGroup(orm, todos, todoId, access.groupId),
      ),
    update: (access, todoId, version, draft) =>
      withDbErrorLog(FAILED, async () => {
        const [updated, current] = await orm.batch([
          orm
            .update(todos)
            .set({ ...draft, version: sql`${todos.version} + 1` })
            .where(
              and(
                byId(access.groupId, todoId),
                eq(todos.version, version),
                referencesExist(access.groupId, draft),
              ),
            )
            .returning({ id: todos.id }),
          select(byId(access.groupId, todoId)),
        ]);
        return updated.length > 0 ? current[0] : undefined;
      }),
    setCompleted: (access, todoId, completed) =>
      withDbErrorLog(FAILED, async () => {
        const now = deps.clock.now().toISOString();
        const [, current] = await orm.batch([
          orm
            .update(todos)
            .set({
              completedAt: completed
                ? sql`coalesce(${todos.completedAt}, ${now})`
                : null,
            })
            .where(byId(access.groupId, todoId)),
          select(byId(access.groupId, todoId)),
        ]);
        return current[0];
      }),
    delete: (access, todoId) =>
      withDbErrorLog(FAILED, async () => {
        const { meta } = await orm
          .delete(todos)
          .where(byId(access.groupId, todoId));
        return meta.changes > 0;
      }),
    findMissingReferences: (access, { memberId, eventId }) =>
      withDbErrorLog(FAILED, async () => {
        const [foundMember, foundEvent] = await Promise.all([
          memberId === null ||
            memberInGroup(orm, access.groupId, memberId).get(),
          eventId === null || event(access.groupId, eventId).get(),
        ]);
        return { member: !foundMember, event: !foundEvent };
      }),
  };
}

import {
  and,
  asc,
  eq,
  exists,
  gte,
  isNull,
  lte,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { IdGenerator } from "../../../shared/application/id-generator";
import { withDbErrorLog } from "../../../shared/infrastructure/log-db-error";
import {
  events,
  memberships,
  todos,
} from "../../../shared/infrastructure/schema";
import type { EventRepository } from "../application/event-repository";

const FAILED = "予定の読み書きに失敗しました";

const columns = {
  id: events.id,
  title: events.title,
  memberId: events.memberId,
  startDate: events.startDate,
  endDate: events.endDate,
  startTime: events.startTime,
  endTime: events.endTime,
  location: events.location,
  note: events.note,
  recurrence: events.recurrence,
  recurrenceUntil: events.recurrenceUntil,
  version: events.version,
};

export function createD1EventRepository(
  db: D1Database,
  deps: { ids: IdGenerator },
): EventRepository {
  const orm = drizzle(db);
  const byId = (groupId: string, eventId: string) =>
    and(eq(events.groupId, groupId), eq(events.id, eventId));

  return {
    list: (access, { from, to }) =>
      withDbErrorLog(FAILED, () =>
        orm
          .select(columns)
          .from(events)
          .where(
            and(
              eq(events.groupId, access.groupId),
              lte(events.startDate, to),
              or(
                and(eq(events.recurrence, "none"), gte(events.endDate, from)),
                and(
                  ne(events.recurrence, "none"),
                  or(
                    isNull(events.recurrenceUntil),
                    // 最後の回は、繰り返しの終了日から予定の長さだけ先まで続く。
                    sql`julianday(${events.recurrenceUntil}) + julianday(${events.endDate}) - julianday(${events.startDate}) >= julianday(${from})`,
                  ),
                ),
              ),
            ),
          )
          .orderBy(asc(events.startDate), asc(events.id)),
      ),
    find: (access, eventId) =>
      withDbErrorLog(FAILED, () =>
        orm
          .select(columns)
          .from(events)
          .where(byId(access.groupId, eventId))
          .get(),
      ),
    create: (access, draft) =>
      withDbErrorLog(FAILED, async () => {
        const id = deps.ids.next();
        // メンバーの確認と追加を1つの文にして、間に変わらないようにする。
        const { meta } = await db
          .prepare(
            "INSERT INTO events (id, group_id, member_id, title, start_date, end_date, start_time, end_time, location, note, recurrence, recurrence_until) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12 WHERE ?3 IS NULL OR EXISTS (SELECT 1 FROM memberships WHERE group_id = ?2 AND id = ?3)",
          )
          .bind(
            id,
            access.groupId,
            draft.memberId,
            draft.title,
            draft.startDate,
            draft.endDate,
            draft.startTime,
            draft.endTime,
            draft.location,
            draft.note,
            draft.recurrence,
            draft.recurrenceUntil,
          )
          .run();
        return meta.changes === 0 ? undefined : { ...draft, id, version: 1 };
      }),
    update: (access, eventId, version, draft) =>
      withDbErrorLog(FAILED, () =>
        orm
          .update(events)
          .set({ ...draft, version: sql`${events.version} + 1` })
          .where(
            and(
              byId(access.groupId, eventId),
              eq(events.version, version),
              draft.memberId === null
                ? undefined
                : exists(
                    orm
                      .select({ id: memberships.id })
                      .from(memberships)
                      .where(
                        and(
                          eq(memberships.groupId, access.groupId),
                          eq(memberships.id, draft.memberId),
                        ),
                      ),
                  ),
            ),
          )
          .returning(columns)
          .get(),
      ),
    delete: (access, eventId) =>
      withDbErrorLog(FAILED, async () => {
        // Todoは残し、紐づけだけを外す。片方だけ終わらないように、1回にまとめる。
        // 編集中のTodoを保存できるように、Todoのversionは増やさない。
        const [, deleted] = await orm.batch([
          orm
            .update(todos)
            .set({ eventId: null })
            .where(
              and(
                eq(todos.groupId, access.groupId),
                eq(todos.eventId, eventId),
              ),
            ),
          orm
            .delete(events)
            .where(byId(access.groupId, eventId))
            .returning({ id: events.id }),
        ]);
        return deleted.length > 0;
      }),
  };
}

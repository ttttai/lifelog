import type { EventDraft, LocalDate } from "@lifelog/contract";
import {
  and,
  asc,
  eq,
  exists,
  gte,
  isNull,
  lte,
  ne,
  notExists,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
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
  events,
  todos,
} from "../../../shared/infrastructure/schema";
import {
  anyIncludes,
  isOneOf,
} from "../../../shared/infrastructure/search-conditions";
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
  categoryId: events.categoryId,
  // batchの結果は列の名前で取り出す。予定には、nameもcolorもない。
  category: { name: categories.name, color: categories.color },
};

const byStartDate = [asc(events.startDate), asc(events.id)];

/** 期間にかかる可能性があるか。繰り返しは展開しない。 */
const mayOverlap = ({ from, to }: { from: LocalDate; to: LocalDate }) =>
  and(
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
  );

export function createD1EventRepository(db: D1Database): EventRepository {
  const orm = drizzle(db);
  const byId = (groupId: string, eventId: string) =>
    and(eq(events.groupId, groupId), eq(events.id, eventId));

  const select = (where: SQL | undefined) =>
    orm
      .select(columns)
      .from(events)
      .leftJoin(
        categories,
        and(
          eq(categories.groupId, events.groupId),
          eq(categories.id, events.categoryId),
        ),
      )
      .where(where);
  // 書き込みと同じ文に入れて、確認した後に消えたり、非表示になったりしないようにする。
  const memberExists = (groupId: string, { memberId }: EventDraft) =>
    memberId === null
      ? undefined
      : exists(memberInGroup(orm, groupId, memberId));
  const categorySelectable = (groupId: string, { categoryId }: EventDraft) =>
    categoryId === null
      ? undefined
      : exists(selectableCategory(orm, groupId, "event", categoryId));

  return {
    list: (access, range) =>
      withDbErrorLog(FAILED, () =>
        select(
          and(eq(events.groupId, access.groupId), mayOverlap(range)),
        ).orderBy(...byStartDate),
      ),
    search: (access, { q, categoryIds, ...range }) =>
      withDbErrorLog(FAILED, () =>
        select(
          and(
            eq(events.groupId, access.groupId),
            mayOverlap(range),
            anyIncludes(
              [events.title, events.location, events.note, categories.name],
              q,
            ),
            isOneOf(events.categoryId, categoryIds),
          ),
        ).orderBy(...byStartDate),
      ),
    find: (access, eventId) =>
      withDbErrorLog(FAILED, () => select(byId(access.groupId, eventId)).get()),
    create: (access, eventId, draft) =>
      withDbErrorLog(FAILED, async () => {
        const [inserted, created] = await orm.batch([
          orm
            .insert(events)
            .select(
              orm
                // 項目の順番がテーブルの定義と違うと、Drizzleがエラーにする。
                .select({
                  id: sql`${eventId}`.as("id"),
                  groupId: sql`${access.groupId}`.as("group_id"),
                  memberId: sql`${draft.memberId}`.as("member_id"),
                  categoryId: sql`${draft.categoryId}`.as("category_id"),
                  categoryKind: sql`'event'`.as("category_kind"),
                  title: sql`${draft.title}`.as("title"),
                  startDate: sql`${draft.startDate}`.as("start_date"),
                  endDate: sql`${draft.endDate}`.as("end_date"),
                  startTime: sql`${draft.startTime}`.as("start_time"),
                  endTime: sql`${draft.endTime}`.as("end_time"),
                  location: sql`${draft.location}`.as("location"),
                  note: sql`${draft.note}`.as("note"),
                  recurrence: sql`${draft.recurrence}`.as("recurrence"),
                  recurrenceUntil: sql`${draft.recurrenceUntil}`.as(
                    "recurrence_until",
                  ),
                  version: sql`1`.as("version"),
                })
                .from(sql`(SELECT 1)`)
                .where(
                  and(
                    notExists(recordWithId(orm, events, eventId)),
                    memberExists(access.groupId, draft),
                    categorySelectable(access.groupId, draft),
                  ),
                ),
            )
            .returning({ id: events.id }),
          select(byId(access.groupId, eventId)),
        ]);
        return inserted.length > 0 ? created[0] : undefined;
      }),
    isIdTaken: (access, eventId) =>
      withDbErrorLog(FAILED, () =>
        isIdInOtherGroup(orm, events, eventId, access.groupId),
      ),
    update: (access, eventId, version, draft) =>
      withDbErrorLog(FAILED, async () => {
        const [updated, current] = await orm.batch([
          orm
            .update(events)
            .set({ ...draft, version: sql`${events.version} + 1` })
            .where(
              and(
                byId(access.groupId, eventId),
                eq(events.version, version),
                memberExists(access.groupId, draft),
                draft.categoryId === null
                  ? undefined
                  : or(
                      eq(events.categoryId, draft.categoryId),
                      categorySelectable(access.groupId, draft),
                    ),
              ),
            )
            .returning({ id: events.id }),
          select(byId(access.groupId, eventId)),
        ]);
        return updated.length > 0 ? current[0] : undefined;
      }),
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
    findInvalidReferences: (access, { memberId, categoryId }) =>
      withDbErrorLog(FAILED, async () => {
        const [foundMember, foundCategory] = await Promise.all([
          memberId === null ||
            memberInGroup(orm, access.groupId, memberId).get(),
          categoryId === null ||
            selectableCategory(orm, access.groupId, "event", categoryId).get(),
        ]);
        return { member: !foundMember, category: !foundCategory };
      }),
  };
}

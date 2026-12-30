import type { Event, EventDraft, LocalDate } from "@lifelog/contract";
import type { GroupAccess } from "../../../shared/application/group-access";

export interface EventRepository {
  // 繰り返しは展開せず、期間にかかる可能性がある予定を返す。
  list(
    access: GroupAccess,
    range: { from: LocalDate; to: LocalDate },
  ): Promise<Event[]>;
  find(access: GroupAccess, eventId: string): Promise<Event | undefined>;
  // memberIdがグループのメンバーでなければ、何も作らずにundefinedを返す。
  create(access: GroupAccess, draft: EventDraft): Promise<Event | undefined>;
  // versionが違うか、memberIdがグループのメンバーでなければ、
  // 何も変えずにundefinedを返す。
  update(
    access: GroupAccess,
    eventId: string,
    version: number,
    draft: EventDraft,
  ): Promise<Event | undefined>;
  delete(access: GroupAccess, eventId: string): Promise<boolean>;
}

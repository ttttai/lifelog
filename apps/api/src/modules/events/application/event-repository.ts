import type {
  Event,
  EventDraft,
  LocalDate,
  RecordSearchQuery,
} from "@lifelog/contract";
import type { GroupAccess } from "../../../shared/application/group-access";

export interface EventRepository {
  // 繰り返しは展開せず、期間にかかる可能性がある予定を返す。
  list(
    access: GroupAccess,
    range: { from: LocalDate; to: LocalDate },
  ): Promise<Event[]>;
  // 名前、場所、メモ、カテゴリの名前のどれかに言葉がある予定を、listと同じ期間の決まりで返す。
  search(access: GroupAccess, query: RecordSearchQuery): Promise<Event[]>;
  find(access: GroupAccess, eventId: string): Promise<Event | undefined>;
  // idが使われているか、メンバーがグループにいないか、カテゴリを選べなければ、
  // 何も作らずにundefinedを返す。
  create(
    access: GroupAccess,
    eventId: string,
    draft: EventDraft,
  ): Promise<Event | undefined>;
  // ほかのグループが、このidを使っているか。
  isIdTaken(access: GroupAccess, eventId: string): Promise<boolean>;
  // versionが違うか、メンバーがグループにいないか、カテゴリを選べなければ、
  // 何も変えずにundefinedを返す。もともと付いているカテゴリは、非表示でも選べる。
  update(
    access: GroupAccess,
    eventId: string,
    version: number,
    draft: EventDraft,
  ): Promise<Event | undefined>;
  delete(access: GroupAccess, eventId: string): Promise<boolean>;
  // グループにいないメンバーや、新しく選べないカテゴリを指定した項目をtrueにする。
  findInvalidReferences(
    access: GroupAccess,
    references: Pick<EventDraft, "memberId" | "categoryId">,
  ): Promise<{ member: boolean; category: boolean }>;
}

import type { AccountBookEntry, LocalDate } from "@lifelog/contract";
import type { EventSource, ReportMember, TodoSource } from "@lifelog/domain";
import type { GroupAccess } from "../../../shared/application/group-access";

type Range = { from: LocalDate; to: LocalDate };

/** カードに載せる記録。ほかの機能のものなので、組み立てるときに渡してもらう。 */
export interface ReportSource {
  // 参加した順に返す。
  listMembers(access: GroupAccess): Promise<ReportMember[]>;
  // 固定費も含む。
  listEntries(access: GroupAccess, range: Range): Promise<AccountBookEntry[]>;
  // 繰り返しは展開しない。
  listEvents(access: GroupAccess, range: Range): Promise<EventSource[]>;
  // 締切の順に返す。
  listDueTodos(access: GroupAccess, range: Range): Promise<TodoSource[]>;
}

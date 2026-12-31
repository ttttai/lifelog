import type { LocalDate, Todo, TodoDraft } from "@lifelog/contract";
import type { GroupAccess } from "../../../shared/application/group-access";

/** 完了済みの一覧で、この位置より後ろを読む。 */
export type CompletedPosition = { completedAt: string; id: string };

export interface TodoRepository {
  listOpen(access: GroupAccess): Promise<Todo[]>;
  // 完了が新しい順に、limit件まで返す。
  listCompleted(
    access: GroupAccess,
    page: { after: CompletedPosition | undefined; limit: number },
  ): Promise<Todo[]>;
  listDue(
    access: GroupAccess,
    range: { from: LocalDate; to: LocalDate },
  ): Promise<Todo[]>;
  // 名前かメモに言葉があるTodoを、完了したものも含めて返す。
  search(access: GroupAccess, text: string): Promise<Todo[]>;
  // 予定がグループになければundefinedを返す。
  listByEvent(
    access: GroupAccess,
    eventId: string,
  ): Promise<Todo[] | undefined>;
  find(access: GroupAccess, todoId: string): Promise<Todo | undefined>;
  // idが使われているか、メンバーか予定がグループになければ、
  // 何も作らずにundefinedを返す。
  create(
    access: GroupAccess,
    todoId: string,
    draft: TodoDraft,
  ): Promise<Todo | undefined>;
  // ほかのグループが、このidを使っているか。
  isIdTaken(access: GroupAccess, todoId: string): Promise<boolean>;
  // versionが違うか、メンバーか予定がグループになければ、
  // 何も変えずにundefinedを返す。
  update(
    access: GroupAccess,
    todoId: string,
    version: number,
    draft: TodoDraft,
  ): Promise<Todo | undefined>;
  // versionは見ず、変えもしない。完了済みなら、完了した日時を変えない。
  setCompleted(
    access: GroupAccess,
    todoId: string,
    completed: boolean,
  ): Promise<Todo | undefined>;
  delete(access: GroupAccess, todoId: string): Promise<boolean>;
  // グループにない番号を指定した項目をtrueにする。
  findMissingReferences(
    access: GroupAccess,
    references: Pick<TodoDraft, "memberId" | "eventId">,
  ): Promise<{ member: boolean; event: boolean }>;
}

import { type TodoDraft, todoProblemMessage } from "@lifelog/contract";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { TodoRepository } from "./todo-repository";

/** メンバーか予定がなくて保存できなかったときに、どちらが原因かを読み直して調べる。 */
export async function unknownReference(
  deps: { todos: TodoRepository },
  access: GroupAccess,
  draft: TodoDraft,
): Promise<AppError> {
  const missing = await deps.todos.findMissingReferences(access, draft);
  return new AppError("validation_failed", [
    ...(missing.member
      ? [
          {
            path: "memberId",
            message: todoProblemMessage("memberId", "not_member"),
          },
        ]
      : []),
    ...(missing.event
      ? [
          {
            path: "eventId",
            message: todoProblemMessage("eventId", "event_not_found"),
          },
        ]
      : []),
  ]);
}

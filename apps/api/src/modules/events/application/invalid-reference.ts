import { type EventDraft, eventProblemMessage } from "@lifelog/contract";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { EventRepository } from "./event-repository";

/** メンバーかカテゴリが正しくなくて保存できなかったときに、どちらが原因かを読み直して調べる。 */
export async function invalidReference(
  deps: { events: EventRepository },
  access: GroupAccess,
  references: Pick<EventDraft, "memberId" | "categoryId">,
): Promise<AppError> {
  const invalid = await deps.events.findInvalidReferences(access, references);
  return new AppError("validation_failed", [
    ...(invalid.member
      ? [
          {
            path: "memberId",
            message: eventProblemMessage("memberId", "not_member"),
          },
        ]
      : []),
    ...(invalid.category
      ? [
          {
            path: "categoryId",
            message: eventProblemMessage("categoryId", "category_unavailable"),
          },
        ]
      : []),
  ]);
}

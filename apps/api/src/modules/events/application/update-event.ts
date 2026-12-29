import type { Event, EventDraft } from "@lifelog/contract";
import type { GroupAccess } from "../../../shared/application/group-access";
import {
  acceptRepeatedUpdate,
  hasSameFields,
} from "../../../shared/application/repeated-save";
import type { EventRepository } from "./event-repository";
import { getEvent } from "./get-event";
import { invalidReference } from "./invalid-reference";

export async function updateEvent(
  deps: { events: EventRepository },
  access: GroupAccess,
  eventId: string,
  { version, ...draft }: EventDraft & { version: number },
): Promise<Event> {
  const updated = await deps.events.update(access, eventId, version, draft);
  if (updated) return updated;

  // 変えられなかった理由を、読み直して調べる。予定がなければnot_foundになる。
  const current = await getEvent(deps, access, eventId);
  // versionは増えるだけなので、同じままならメンバーかカテゴリが原因。
  if (current.version === version) {
    throw await invalidReference(deps, access, {
      memberId: draft.memberId,
      // もともと付いているカテゴリは、原因にならない。
      categoryId:
        draft.categoryId === current.categoryId ? null : draft.categoryId,
    });
  }
  return acceptRepeatedUpdate(
    current,
    version,
    hasSameFields<EventDraft>(current, draft),
  );
}

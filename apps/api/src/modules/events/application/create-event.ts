import type { Event, EventDraft } from "@lifelog/contract";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { EventRepository } from "./event-repository";
import { invalidReference } from "./invalid-reference";

export async function createEvent(
  deps: { events: EventRepository },
  access: GroupAccess,
  draft: EventDraft,
): Promise<Event> {
  const event = await deps.events.create(access, draft);
  if (!event) throw await invalidReference(deps, access, draft);
  return event;
}

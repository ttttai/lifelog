import type { Event, EventDraft } from "@lifelog/contract";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { EventRepository } from "./event-repository";
import { unknownMember } from "./unknown-member";

export async function createEvent(
  deps: { events: EventRepository },
  access: GroupAccess,
  draft: EventDraft,
): Promise<Event> {
  const event = await deps.events.create(access, draft);
  if (!event) throw unknownMember();
  return event;
}

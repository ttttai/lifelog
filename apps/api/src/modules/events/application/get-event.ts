import type { Event } from "@lifelog/contract";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { EventRepository } from "./event-repository";

export async function getEvent(
  deps: { events: EventRepository },
  access: GroupAccess,
  eventId: string,
): Promise<Event> {
  const event = await deps.events.find(access, eventId);
  if (!event) throw new AppError("not_found");
  return event;
}

import type { EventsResponse, LocalDate } from "@lifelog/contract";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { EventRepository } from "./event-repository";

export async function listEvents(
  deps: { events: EventRepository },
  access: GroupAccess,
  range: { from: LocalDate; to: LocalDate },
): Promise<EventsResponse> {
  return { events: await deps.events.list(access, range) };
}

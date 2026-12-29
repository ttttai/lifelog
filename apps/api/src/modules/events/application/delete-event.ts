import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { EventRepository } from "./event-repository";

export async function deleteEvent(
  deps: { events: EventRepository },
  access: GroupAccess,
  eventId: string,
): Promise<void> {
  if (!(await deps.events.delete(access, eventId))) {
    throw new AppError("not_found");
  }
}

import type { Event, EventDraft, NewRecord } from "@lifelog/contract";
import type { GroupAccess } from "../../../shared/application/group-access";
import {
  createOnce,
  hasSameFields,
} from "../../../shared/application/repeated-save";
import type { EventRepository } from "./event-repository";
import { invalidReference } from "./invalid-reference";
import { updateEvent } from "./update-event";

export const createEvent = (
  deps: { events: EventRepository },
  access: GroupAccess,
  { id, ...draft }: NewRecord<EventDraft>,
): Promise<{ saved: Event; isNew: boolean }> =>
  createOnce<Event>({
    create: () => deps.events.create(access, id, draft),
    find: () => deps.events.find(access, id),
    isSame: (saved) => hasSameFields<EventDraft>(saved, draft),
    replace: ({ version }) =>
      updateEvent(deps, access, id, { ...draft, version }),
    isIdTaken: () => deps.events.isIdTaken(access, id),
    refusal: () => invalidReference(deps, access, draft),
  });

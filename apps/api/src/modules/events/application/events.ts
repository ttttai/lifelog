import {
  type Event,
  type EventDraft,
  type EventsResponse,
  eventProblemMessage,
  type LocalDate,
  type NewRecord,
  type RecordSearchQuery,
} from "@lifelog/contract";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import {
  acceptRepeatedUpdate,
  createOnce,
  hasSameFields,
} from "../../../shared/application/repeated-save";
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

export async function listEvents(
  deps: { events: EventRepository },
  access: GroupAccess,
  range: { from: LocalDate; to: LocalDate },
): Promise<EventsResponse> {
  return { events: await deps.events.list(access, range) };
}

export async function searchEvents(
  deps: { events: EventRepository },
  access: GroupAccess,
  query: RecordSearchQuery,
): Promise<EventsResponse> {
  return { events: await deps.events.search(access, query) };
}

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

export async function deleteEvent(
  deps: { events: EventRepository },
  access: GroupAccess,
  eventId: string,
): Promise<void> {
  if (!(await deps.events.delete(access, eventId))) {
    throw new AppError("not_found");
  }
}

/** メンバーかカテゴリが正しくなくて保存できなかったときに、どちらが原因かを読み直して調べる。 */
async function invalidReference(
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

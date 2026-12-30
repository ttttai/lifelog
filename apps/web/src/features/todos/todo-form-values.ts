import {
  type LocalDate,
  type Todo,
  type TodoDraft,
  todoDraftSchema,
} from "@lifelog/contract";
import type { AddDraft } from "../../lib/add-draft";
import { type ParsedDraft, parseDraft } from "../../lib/parse-draft";

/** 紐づける予定。 */
export type LinkedEvent = { id: string; title: string };

/** 入力欄の値。締切日がなければ空文字になる。 */
export type TodoFormValues = AddDraft & {
  dueDate: string;
  event: LinkedEvent | null;
  note: string;
};

export const newValues = (
  draft: AddDraft,
  { event, dueDate }: { event: LinkedEvent | null; dueDate: LocalDate | null },
): TodoFormValues => ({ ...draft, event, dueDate: dueDate ?? "", note: "" });

export const editValues = (todo: Todo): TodoFormValues => ({
  title: todo.title,
  memberId: todo.memberId,
  dueDate: todo.dueDate ?? "",
  event: todo.eventId
    ? { id: todo.eventId, title: todo.eventTitle ?? "" }
    : null,
  note: todo.note ?? "",
});

/** APIと同じ規則で確かめる。 */
export const checkValues = ({
  event,
  dueDate,
  ...values
}: TodoFormValues): ParsedDraft<TodoDraft> =>
  parseDraft(todoDraftSchema, {
    ...values,
    dueDate: dueDate || null,
    eventId: event?.id ?? null,
  });

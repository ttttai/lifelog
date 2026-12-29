import type { Group } from "@lifelog/contract";
import { EventPicker } from "../features/events/event-picker";
import type { EventPickerSlot } from "../features/todos/todo-form";
import { useToday } from "../lib/use-today";
import { useFormSheet } from "./use-form-sheet";

/** Todoのフォームで、紐づく予定を選ぶ画面。 */
export function useEventPicker(group: Group): EventPickerSlot {
  const today = useToday();
  const sheet = useFormSheet(group);

  return {
    isOpen: sheet.name === "event",
    open: () => sheet.open("event"),
    close: sheet.close,
    render: (props) => <EventPicker group={group} today={today} {...props} />,
  };
}

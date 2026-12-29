import { type Group, isCalendarDate } from "@lifelog/contract";
import { useParams, useSearch } from "@tanstack/react-router";
import { ItemLoading } from "../components/item-placeholders";
import { EventPicker } from "../features/events/event-picker";
import { useEvent } from "../features/events/use-events";
import { AddTodoScreen } from "../features/todos/add-todo-screen";
import { EditTodoScreen } from "../features/todos/edit-todo-screen";
import type { EventPickerSlot } from "../features/todos/todo-form";
import { hasFailed } from "../lib/query-client";
import { useToday } from "../lib/use-today";
import { AddKindSwitch, useAddDraft } from "./add-kind-switch";
import { useLeave } from "./use-leave";
import { withGroup } from "./with-group";

function useEventPicker(group: Group): EventPickerSlot {
  const today = useToday();
  return (props) => <EventPicker group={group} today={today} {...props} />;
}

export const AddTodo = withGroup(function AddTodo({ group }) {
  const { day, event: eventId, member } = useSearch({ from: "/todos/new" });
  const draft = useAddDraft(group, member);
  const eventPicker = useEventPicker(group);
  const leave = useLeave("/todos");
  // 予定の画面から来たら、その予定に紐づける。
  const event = useEvent(group.id, eventId);
  const isReady = eventId === undefined || event.data !== undefined;

  return (
    <AddTodoScreen
      group={group}
      draft={draft}
      link={
        isReady && {
          event: event.data ?? null,
          dueDate:
            day && isCalendarDate(day) ? day : (event.data?.startDate ?? null),
        }
      }
      loading={
        <ItemLoading
          failureMessage="予定を読み込めませんでした"
          failed={hasFailed(event)}
          retrying={event.isFetching}
          onRetry={() => event.refetch()}
        />
      }
      kindSwitch={(current) => <AddKindSwitch kind="todo" {...current} />}
      eventPicker={eventPicker}
      onCancel={leave}
      onSaved={leave}
    />
  );
});

export const EditTodo = withGroup(function EditTodo({ group }) {
  const { todoId } = useParams({ from: "/todos/$todoId/edit" });
  const eventPicker = useEventPicker(group);
  const leave = useLeave("/todos");
  return (
    <EditTodoScreen
      key={todoId}
      group={group}
      todoId={todoId}
      eventPicker={eventPicker}
      onClose={leave}
    />
  );
});

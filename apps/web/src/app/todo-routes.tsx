import { dueDateFromEvent, isCalendarDate } from "@lifelog/contract";
import { useParams, useSearch } from "@tanstack/react-router";
import { ItemLoading } from "../components/item-placeholders";
import { useEvent } from "../features/events/use-events";
import { AddTodoScreen } from "../features/todos/add-todo-screen";
import { EditTodoScreen } from "../features/todos/edit-todo-screen";
import { hasFailed } from "../lib/query-client";
import { useToday } from "../lib/use-today";
import { AddKindSwitch, useAddDraft, useAddIds } from "./add-kind-switch";
import { useEventPicker } from "./use-event-picker";
import { useLeave } from "./use-leave";
import { useNotifySaved } from "./use-notify-saved";
import { withGroup } from "./with-group";

export const AddTodo = withGroup(function AddTodo({ group }) {
  const { day, event: eventId, member } = useSearch({ from: "/todos/new" });
  const today = useToday();
  const draft = useAddDraft(group, member);
  const { ids, dropDraft } = useAddIds();
  const eventPicker = useEventPicker(group);
  const leave = useLeave("/todos");
  const notifySaved = useNotifySaved(group);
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
          isDeleted: event.data === null,
          dueDate:
            day && isCalendarDate(day)
              ? day
              : event.data
                ? dueDateFromEvent(event.data, today)
                : null,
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
      kindSwitch={(current) => (
        <AddKindSwitch kind="todo" ids={ids} {...current} />
      )}
      eventPicker={eventPicker}
      recordId={ids.todo}
      onCreated={dropDraft}
      onCancel={leave}
      onSaved={(todo) =>
        leave(undefined, () => notifySaved({ kind: "todo", todo, isNew: true }))
      }
    />
  );
});

export const EditTodo = withGroup(function EditTodo({ group }) {
  const { todoId } = useParams({ from: "/todos/$todoId/edit" });
  const eventPicker = useEventPicker(group);
  const leave = useLeave("/todos");
  const notifySaved = useNotifySaved(group);
  return (
    <EditTodoScreen
      key={todoId}
      group={group}
      todoId={todoId}
      eventPicker={eventPicker}
      onClose={leave}
      onSaved={(todo) =>
        leave(undefined, () =>
          notifySaved({ kind: "todo", todo, isNew: false }),
        )
      }
    />
  );
});

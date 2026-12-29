import { isCalendarDate } from "@lifelog/contract";
import { useParams, useSearch } from "@tanstack/react-router";
import { ReloadErrorNotice } from "../components/load-error";
import { AddEventScreen } from "../features/events/add-event-screen";
import { EditEventScreen } from "../features/events/edit-event-screen";
import { EventDetailScreen } from "../features/events/event-detail-screen";
import { useEvent } from "../features/events/use-events";
import { EventTodos } from "../features/todos/event-todos";
import { useReloadTodos } from "../features/todos/todo-cache";
import { useEventTodos } from "../features/todos/use-todos";
import { useToday } from "../lib/use-today";
import { AddKindSwitch, useAddDraft, useAddIds } from "./add-kind-switch";
import { useCategoryPicker } from "./use-category-picker";
import { useLeave } from "./use-leave";
import { useNotifySaved } from "./use-notify-saved";
import { withGroup } from "./with-group";

export const AddEvent = withGroup(function AddEvent({ group }) {
  const { day, member } = useSearch({ from: "/events/new" });
  const today = useToday();
  const draft = useAddDraft(group, member);
  const { ids, dropDraft } = useAddIds();
  const categoryPicker = useCategoryPicker(group);
  const leave = useLeave();
  const notifySaved = useNotifySaved(group);
  return (
    <AddEventScreen
      group={group}
      day={day && isCalendarDate(day) ? day : today}
      draft={draft}
      kindSwitch={(current) => (
        <AddKindSwitch kind="event" ids={ids} {...current} />
      )}
      categoryPicker={categoryPicker}
      recordId={ids.event}
      onCreated={dropDraft}
      onCancel={leave}
      onSaved={(event) =>
        leave(event.startDate, () => notifySaved({ kind: "event", event }))
      }
    />
  );
});

export const EventDetail = withGroup(function EventDetail({ group }) {
  const { eventId } = useParams({ from: "/events/$eventId" });
  const today = useToday();
  const event = useEvent(group.id, eventId);
  const todos = useEventTodos(group.id, eventId);
  const reloadTodos = useReloadTodos(group.id);
  const leave = useLeave();
  return (
    <EventDetailScreen
      key={eventId}
      group={group}
      eventId={eventId}
      today={today}
      todos={<EventTodos group={group} eventId={eventId} today={today} />}
      notice={<ReloadErrorNotice queries={[event, todos]} className="mt-3" />}
      todoCount={todos.data?.todos.length}
      onChange={reloadTodos}
      onClose={leave}
    />
  );
});

export const EditEvent = withGroup(function EditEvent({ group }) {
  const { eventId } = useParams({ from: "/events/$eventId/edit" });
  const categoryPicker = useCategoryPicker(group);
  const reloadTodos = useReloadTodos(group.id);
  const leave = useLeave();
  const notifySaved = useNotifySaved(group);
  return (
    <EditEventScreen
      key={eventId}
      group={group}
      eventId={eventId}
      categoryPicker={categoryPicker}
      onChange={reloadTodos}
      onClose={leave}
      onSaved={(event) =>
        leave(event.startDate, () => notifySaved({ kind: "event", event }))
      }
    />
  );
});

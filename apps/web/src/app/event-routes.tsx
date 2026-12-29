import { isCalendarDate } from "@lifelog/contract";
import { useParams, useSearch } from "@tanstack/react-router";
import { AddEventScreen } from "../features/events/add-event-screen";
import { EditEventScreen } from "../features/events/edit-event-screen";
import { EventDetailScreen } from "../features/events/event-detail-screen";
import { useToday } from "../lib/use-today";
import { useLeave } from "./use-leave";
import { withGroup } from "./with-group";

export const AddEvent = withGroup(function AddEvent({ group }) {
  const { day, member } = useSearch({ from: "/events/new" });
  const today = useToday();
  const leave = useLeave();
  return (
    <AddEventScreen
      group={group}
      day={day && isCalendarDate(day) ? day : today}
      // 知らないメンバーは、カレンダーと同じく全体として扱う。
      member={group.members.find(({ id }) => id === member)?.id}
      onCancel={leave}
      onSaved={leave}
    />
  );
});

export const EventDetail = withGroup(function EventDetail({ group }) {
  const { eventId } = useParams({ from: "/events/$eventId" });
  const today = useToday();
  const leave = useLeave();
  return (
    <EventDetailScreen
      key={eventId}
      group={group}
      eventId={eventId}
      today={today}
      onClose={leave}
    />
  );
});

export const EditEvent = withGroup(function EditEvent({ group }) {
  const { eventId } = useParams({ from: "/events/$eventId/edit" });
  const leave = useLeave();
  return (
    <EditEventScreen
      key={eventId}
      group={group}
      eventId={eventId}
      onClose={leave}
    />
  );
});

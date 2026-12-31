import {
  type Event,
  type EventDraft,
  type EventsResponse,
  eventSchema,
  type NewRecord,
} from "@lifelog/contract";
import {
  matchQuery,
  type QueryClient,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { z } from "zod";
import { isNotFound, requestJson } from "../../lib/api-client";
import { checkGroup } from "../../lib/query-client";
import {
  eventKey,
  eventPath,
  monthsKey,
  searchesKey,
  singlesKey,
} from "./event-queries";

// 予定は月をまたぎ、繰り返すこともあるので、読み込み済みのすべての月を直す。
// どの日に出るかは画面で計算するので、かからない月に入れても何も出ない。
async function applyChange(
  client: QueryClient,
  groupId: string,
  eventId: string,
  event: Event | null,
) {
  const months = { queryKey: monthsKey(groupId) };
  const single = { queryKey: eventKey(groupId, eventId) };
  // 保存する前に始まった読み込みに、古い内容で上書きされないようにする。
  await Promise.all([
    client.cancelQueries(months),
    client.cancelQueries(single),
  ]);
  // 言葉に合うかどうかは読み直すまでわからないので、検索の結果には足さない。
  const searches = { queryKey: searchesKey(groupId) };
  client.setQueriesData<EventsResponse>(
    searches,
    (current) =>
      current && {
        events: current.events.flatMap((each) =>
          each.id !== eventId ? [each] : event ? [event] : [],
        ),
      },
  );
  client.setQueriesData<EventsResponse>(
    { ...months, predicate: (query) => !matchQuery(searches, query) },
    (current) =>
      current && {
        events: [
          ...current.events.filter(({ id }) => id !== eventId),
          ...(event ? [event] : []),
        ],
      },
  );
  client.setQueryData(single.queryKey, event);
}

// 失敗と伝わっても、サーバーでは済んでいることがあるので、いつも読み直す。
const reloadMonths = (client: QueryClient, groupId: string) =>
  void client.invalidateQueries({ queryKey: monthsKey(groupId) });

/** カテゴリが変わったときに使う。予定には、カテゴリの名前と色が付いている。 */
export function useReloadEvents(groupId: string) {
  const client = useQueryClient();
  return () => {
    reloadMonths(client, groupId);
    void client.invalidateQueries({ queryKey: singlesKey(groupId) });
  };
}

export function useCreateEvent(groupId: string, onCreated?: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: NewRecord<EventDraft>) =>
      requestJson(`/api/groups/${groupId}/events`, {
        method: "POST",
        body,
        schema: eventSchema,
      }),
    onSuccess: (event) => {
      onCreated?.();
      return applyChange(client, groupId, event.id, event);
    },
    onError: (error) => {
      if (isNotFound(error)) checkGroup(client);
    },
    onSettled: () => reloadMonths(client, groupId),
  });
}

// 相手が先に削除していたら、削除された予定として扱う。
async function markDeleted(
  client: QueryClient,
  groupId: string,
  eventId: string,
) {
  await applyChange(client, groupId, eventId, null);
  checkGroup(client);
}

/** onChangeは、紐づくものを読み直すために、変わったかもしれないときに呼ぶ。 */
export function useUpdateEvent(
  groupId: string,
  eventId: string,
  onChange: () => void,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: EventDraft & { version: number }) =>
      requestJson(eventPath(groupId, eventId), {
        method: "PUT",
        body,
        schema: eventSchema,
      }),
    onSuccess: (event) => applyChange(client, groupId, eventId, event),
    onError: async (error) => {
      if (isNotFound(error)) await markDeleted(client, groupId, eventId);
    },
    onSettled: () => {
      reloadMonths(client, groupId);
      onChange();
    },
  });
}

export function useDeleteEvent(groupId: string, onChange: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id }: Event) =>
      requestJson(eventPath(groupId, id), {
        method: "DELETE",
        schema: z.undefined(),
      }),
    onSuccess: (_, { id }) => applyChange(client, groupId, id, null),
    onError: async (error, { id }) => {
      if (isNotFound(error)) await markDeleted(client, groupId, id);
    },
    onSettled: () => {
      reloadMonths(client, groupId);
      onChange();
    },
  });
}

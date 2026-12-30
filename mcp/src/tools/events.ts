import {
  createEventRequestSchema,
  eventSchema,
  eventsResponseSchema,
  occurrencesBetween,
  updateEventRequestSchema,
} from "@lifelog/contract";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Api } from "../lifelog/api";
import { addRecords } from "../records/add-records";
import { deleteRecords } from "../records/delete-records";
import { updateRecord } from "../records/update-record";
import { dateField, dateRangeInput, dateRangeQuery } from "./date-range";
import {
  adding,
  confirmedField,
  deleteInput,
  deleting,
  manyOf,
  recordIdField,
  sourceIdField,
  updating,
} from "./record-input";
import { runTool } from "./tool-result";

const fields = {
  title: z.string().describe("予定名"),
  memberId: z
    .string()
    .nullable()
    .describe("get_overviewのメンバーの番号。nullは全員の予定"),
  categoryId: z
    .string()
    .nullable()
    .describe("get_overviewの予定のカテゴリの番号。nullはカテゴリなし"),
  startDate: dateField("開始日"),
  endDate: dateField("終了日。この日を含む"),
  startTime: z
    .string()
    .nullable()
    .describe("開始時刻（HH:MM）。終日の予定は、開始と終了の両方をnullにする"),
  endTime: z.string().nullable().describe("終了時刻（HH:MM）"),
  location: z.string().nullable().describe("場所"),
  note: z.string().nullable().describe("メモ"),
  recurrence: eventSchema.shape.recurrence.describe("繰り返し。noneはなし"),
  recurrenceUntil: dateField(
    "繰り返しの最後の日。この日を含む。nullは終わりなし",
  ).nullable(),
};

const { title, startDate, ...optionalFields } = fields;
const newEvent = z
  .strictObject({ sourceId: sourceIdField, ...optionalFields })
  .partial()
  .extend({ title, startDate });

const addInput = z.strictObject({
  events: manyOf(newEvent),
  confirmed: confirmedField,
});
const updateInput = z
  .strictObject(fields)
  .partial()
  .extend({ id: recordIdField });

export function registerEventTools(server: McpServer, api: Api): void {
  server.registerTool(
    "list_events",
    {
      title: "予定を見る",
      description:
        "期間に重なる予定を返す。繰り返しの予定は1件にまとめ、期間内の回の開始日をoccurrencesに入れる。startDateとendDateは最初の回の日。memberIdがnullなら全員の予定、startTimeがnullなら終日の予定。",
      inputSchema: dateRangeInput,
      annotations: { readOnlyHint: true },
    },
    (range) =>
      runTool(async () => {
        const query = dateRangeQuery(range);
        const { events } = await api.get(
          await api.groupPath(`events?${query}`),
          eventsResponseSchema,
        );
        return {
          events: events.flatMap((event) => {
            // APIは、期間に回がない繰り返しの予定も返す。
            const occurrences = occurrencesBetween(event, range.from, range.to);
            if (occurrences.length === 0) return [];
            if (event.recurrence === "none") return [event];
            const dates = occurrences.map(({ startDate }) => startDate);
            return [{ ...event, occurrences: dates }];
          }),
        };
      }),
  );
  server.registerTool(
    "add_events",
    {
      title: "予定を追加する",
      description:
        "予定を100件まで追加する。省いた項目は、全員の、終日の、1日だけの、繰り返さない予定になる。2件以上のときは、1回目は何も追加せずに内容を返す。",
      inputSchema: addInput,
      annotations: adding,
    },
    ({ events, confirmed }) =>
      runTool(() =>
        addRecords({
          api,
          kind: "event",
          path: "events",
          items: events,
          toRequest: (event) => ({
            memberId: null,
            categoryId: null,
            endDate: event.startDate,
            startTime: null,
            endTime: null,
            location: null,
            note: null,
            recurrence: "none",
            recurrenceUntil: null,
            ...event,
          }),
          schema: createEventRequestSchema,
          confirmed,
        }),
      ),
  );
  server.registerTool(
    "update_event",
    {
      title: "予定を変える",
      description:
        "指定した項目だけを変える。省いた項目は今のままになり、nullを渡した項目は消える。日を移すときは、startDateとendDateの両方を渡す。繰り返しの予定は、すべての回が変わる。",
      inputSchema: updateInput,
      annotations: updating,
    },
    ({ id, ...changes }) =>
      runTool(() =>
        updateRecord({
          api,
          path: `events/${encodeURIComponent(id)}`,
          changes,
          saved: eventSchema,
          request: updateEventRequestSchema,
        }),
      ),
  );
  server.registerTool(
    "delete_events",
    {
      title: "予定を削除する",
      description:
        "予定を100件まで削除する。元に戻せない。繰り返しの予定は、すべての回が消える。1回目は何も消さずに内容を返す。",
      inputSchema: deleteInput,
      annotations: deleting,
    },
    ({ ids, confirmed }) =>
      runTool(() => deleteRecords({ api, path: "events", ids, confirmed })),
  );
}

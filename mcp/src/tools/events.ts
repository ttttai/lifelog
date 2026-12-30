import { eventsResponseSchema, occurrencesBetween } from "@lifelog/contract";
import type { McpServer } from "@modelcontextprotocol/server";
import type { Api } from "../lifelog/api";
import { dateRangeInput, dateRangeQuery } from "./date-range";
import { runTool } from "./tool-result";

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
}

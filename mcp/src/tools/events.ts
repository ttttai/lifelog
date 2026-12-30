import { eventsResponseSchema } from "@lifelog/contract";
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
        "期間に重なる予定を返す。繰り返しの予定は1件だけ返し、startDateは最初の回の日になる。memberIdがnullなら全員の予定、startTimeがnullなら終日の予定。",
      inputSchema: dateRangeInput,
      annotations: { readOnlyHint: true },
    },
    (range) =>
      runTool(async () => {
        const query = dateRangeQuery(range);
        return api.get(
          await api.groupPath(`events?${query}`),
          eventsResponseSchema,
        );
      }),
  );
}

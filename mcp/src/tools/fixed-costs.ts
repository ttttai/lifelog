import { fixedCostsResponseSchema } from "@lifelog/contract";
import type { McpServer } from "@modelcontextprotocol/server";
import type { Api } from "../lifelog/api";
import { runTool } from "./tool-result";

export function registerFixedCostTools(server: McpServer, api: Api): void {
  server.registerTool(
    "list_fixed_costs",
    {
      title: "固定費の設定を見る",
      description:
        "毎月の固定費の設定を、終わったものも含めて返す。revisionsは、effectiveMonthの月から先の内容。endMonthがnullなら終わりなし。",
      annotations: { readOnlyHint: true },
    },
    () =>
      runTool(async () =>
        api.get(await api.groupPath("fixed-costs"), fixedCostsResponseSchema),
      ),
  );
}

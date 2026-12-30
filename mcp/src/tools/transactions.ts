import { accountBookResponseSchema } from "@lifelog/contract";
import type { McpServer } from "@modelcontextprotocol/server";
import type { Api } from "../lifelog/api";
import { dateRangeInput, dateRangeQuery } from "./date-range";
import { runTool } from "./tool-result";

export function registerTransactionTools(server: McpServer, api: Api): void {
  server.registerTool(
    "list_account_book",
    {
      title: "家計簿を見る",
      description:
        "期間内の支出、収入、固定費を返す。金額は円。source.typeがtransactionなら支出か収入、fixedCostなら固定費から出したもの。sharesは支出のメンバーごとの負担額。",
      inputSchema: dateRangeInput,
      annotations: { readOnlyHint: true },
    },
    (range) =>
      runTool(async () => {
        const query = dateRangeQuery(range);
        return api.get(
          await api.groupPath(`account-book?${query}`),
          accountBookResponseSchema,
        );
      }),
  );
}

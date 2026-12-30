import {
  CATEGORY_COLORS,
  categoriesResponseSchema,
  categorySchema,
  createCategoryRequestSchema,
} from "@lifelog/contract";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Api } from "../lifelog/api";
import { adding } from "./record-input";
import { runTool } from "./tool-result";

const addInput = z.strictObject({
  kind: categorySchema.shape.kind.describe(
    "eventは予定、expenseは支出と固定費、incomeは収入",
  ),
  name: z.string().describe("カテゴリ名"),
  color: z.enum(CATEGORY_COLORS).describe("色"),
});

export function registerCategoryTools(server: McpServer, api: Api): void {
  server.registerTool(
    "add_category",
    {
      title: "カテゴリを追加する",
      description:
        "カテゴリを1件追加する。同じ種類に同じ名前があれば、追加せずにそのカテゴリを返す。hiddenがtrueのカテゴリは、アプリの画面で表示に戻すまで使えない。追加したカテゴリは、アプリで非表示にはできるが、消せない。",
      inputSchema: addInput,
      annotations: adding,
    },
    (input) => runTool(() => addCategory(api, input)),
  );
}

async function addCategory(api: Api, input: z.infer<typeof addInput>) {
  const draft = createCategoryRequestSchema.parse(input);
  const { categories } = await api.get(
    await api.groupPath(`categories?kind=${draft.kind}`),
    categoriesResponseSchema,
  );
  const same = categories.find(({ name }) => name === draft.name);
  if (same) return { status: "already_exists", category: same };
  const category = await api.send(
    "POST",
    await api.groupPath("categories"),
    draft,
    categorySchema,
  );
  return { status: "saved", category };
}

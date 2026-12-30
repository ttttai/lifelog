import {
  completedTodosResponseSchema,
  todosResponseSchema,
} from "@lifelog/contract";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Api } from "../lifelog/api";
import { dateField, dateRangeQuery } from "./date-range";
import { runTool } from "./tool-result";

const listInput = z.object({
  status: z
    .enum(["open", "completed", "due"])
    .describe(
      "open: 未完了のすべて。completed: 完了済みを新しい順に。due: 締切がfromからtoまでのもの（完了済みも含む）",
    ),
  from: dateField("dueのときだけ使う、最初の日").optional(),
  to: dateField(
    "dueのときだけ使う、最後の日。最初の日から100日以内",
  ).optional(),
  cursor: z
    .string()
    .optional()
    .describe("completedの続きを読むときに、前の結果のnextCursorを渡す"),
});

export function registerTodoTools(server: McpServer, api: Api): void {
  server.registerTool(
    "list_todos",
    {
      title: "Todoを見る",
      description:
        "Todoを返す。memberIdがnullなら全員のTodo、completedAtがnullなら未完了。",
      inputSchema: listInput,
      annotations: { readOnlyHint: true },
    },
    (input) => runTool(() => listTodos(api, input)),
  );
}

async function listTodos(
  api: Api,
  { status, cursor, ...range }: z.infer<typeof listInput>,
) {
  if (status === "completed") {
    const query = cursor ? `?${new URLSearchParams({ cursor })}` : "";
    return api.get(
      await api.groupPath(`todos/completed${query}`),
      completedTodosResponseSchema,
    );
  }
  const path =
    status === "due" ? `todos/due?${dateRangeQuery(range)}` : "todos/open";
  return api.get(await api.groupPath(path), todosResponseSchema);
}

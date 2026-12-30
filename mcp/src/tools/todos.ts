import {
  completedTodosResponseSchema,
  createTodoRequestSchema,
  todoSchema,
  todosResponseSchema,
  updateTodoRequestSchema,
} from "@lifelog/contract";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Api } from "../lifelog/api";
import { addRecords } from "../records/add-records";
import { deleteRecords } from "../records/delete-records";
import { updateRecord } from "../records/update-record";
import { dateField, dateRangeQuery } from "./date-range";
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

const title = z.string().describe("タイトル");
const optionalFields = {
  dueDate: dateField("締切日。nullは締切なし").nullable(),
  memberId: z
    .string()
    .nullable()
    .describe("担当者。get_overviewのメンバーの番号。nullは全員"),
  eventId: z.string().nullable().describe("紐づける予定の番号"),
  note: z.string().nullable().describe("メモ"),
};

const addInput = z.strictObject({
  todos: manyOf(
    z
      .strictObject({ sourceId: sourceIdField, ...optionalFields })
      .partial()
      .extend({ title }),
  ),
  confirmed: confirmedField,
});
const updateInput = z
  .strictObject({
    title,
    ...optionalFields,
    completed: z.boolean().describe("trueで完了、falseで未完了に戻す"),
  })
  .partial()
  .extend({ id: recordIdField });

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
  server.registerTool(
    "add_todos",
    {
      title: "Todoを追加する",
      description:
        "Todoを100件まで追加する。省いた項目は、締切なしの、全員のTodoになる。2件以上のときは、1回目は何も追加せずに内容を返す。",
      inputSchema: addInput,
      annotations: adding,
    },
    ({ todos, confirmed }) =>
      runTool(() =>
        addRecords({
          api,
          kind: "todo",
          path: "todos",
          items: todos,
          toRequest: (todo) => ({
            dueDate: null,
            memberId: null,
            eventId: null,
            note: null,
            ...todo,
          }),
          schema: createTodoRequestSchema,
          confirmed,
        }),
      ),
  );
  server.registerTool(
    "update_todo",
    {
      title: "Todoを変える",
      description:
        "指定した項目だけを変える。完了にすることと、未完了に戻すこともできる。省いた項目は今のままになり、nullを渡した項目は消える。",
      inputSchema: updateInput,
      annotations: updating,
    },
    (input) => runTool(() => updateTodo(api, input)),
  );
  server.registerTool(
    "delete_todos",
    {
      title: "Todoを削除する",
      description:
        "Todoを100件まで削除する。元に戻せない。終わったTodoは、削除せずにupdate_todoで完了にする。1回目は何も消さずに内容を返す。",
      inputSchema: deleteInput,
      annotations: deleting,
    },
    ({ ids, confirmed }) =>
      runTool(() => deleteRecords({ api, path: "todos", ids, confirmed })),
  );
}

async function updateTodo(
  api: Api,
  { id, completed, ...changes }: z.infer<typeof updateInput>,
) {
  const path = `todos/${encodeURIComponent(id)}`;
  const hasChanges = Object.values(changes).some(
    (value) => value !== undefined,
  );
  if (completed === undefined || hasChanges) {
    const todo = await updateRecord({
      api,
      path,
      changes,
      saved: todoSchema,
      request: updateTodoRequestSchema,
    });
    if (completed === undefined) return todo;
  }
  return api.send(
    "PUT",
    await api.groupPath(`${path}/completion`),
    { completed },
    todoSchema,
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

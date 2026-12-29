import {
  checkTodo,
  TODO_NOTE_MAX_LENGTH,
  TODO_TITLE_MAX_LENGTH,
  type TodoDraft,
  type TodoProblem,
} from "@lifelog/domain";
import { z } from "zod";
import { checkDraft } from "./check-draft";
import { newRecordFields } from "./new-record";

const labels: Record<keyof TodoDraft, string> = {
  title: "タイトル",
  dueDate: "締切日",
  memberId: "担当者",
  eventId: "紐づく予定",
  note: "メモ",
};

const maxLengths: Partial<Record<keyof TodoDraft, number>> = {
  title: TODO_TITLE_MAX_LENGTH,
  note: TODO_NOTE_MAX_LENGTH,
};

/** APIと画面が同じ文言を使う。 */
export function todoProblemMessage(
  path: keyof TodoDraft,
  reason: TodoProblem,
): string {
  const label = labels[path];
  switch (reason) {
    case "empty":
      return `${label}を入力してください`;
    case "too_long":
      return `${label}は${maxLengths[path]}文字以内で入力してください`;
    case "invalid_date":
      return `${label}を正しく入力してください`;
    case "not_member":
      return "グループのメンバーを選んでください";
    case "event_not_found":
      return "紐づく予定が見つかりません。選び直してください";
  }
}

// 型が違うときの理由。
const text = (path: keyof TodoDraft, reason: TodoProblem) =>
  z.string({ error: todoProblemMessage(path, reason) });

const draftFields = z.object({
  title: text("title", "empty"),
  dueDate: text("dueDate", "invalid_date").nullable(),
  memberId: text("memberId", "not_member").nullable(),
  eventId: text("eventId", "event_not_found").nullable(),
  note: z.string({ error: "メモを正しく入力してください" }).nullable(),
});

const check = checkDraft(checkTodo, todoProblemMessage);

export const todoDraftSchema = draftFields.transform(check);

export const createTodoRequestSchema = draftFields
  .extend(newRecordFields)
  .transform(check);

export const updateTodoRequestSchema = draftFields
  .extend({ version: z.int({ error: "読み込み直してください" }) })
  .transform(check);

export const todoCompletionSchema = z.object({
  completed: z.boolean({ error: "完了かどうかを指定してください" }),
});

export const todoSchema = draftFields.extend({
  id: z.string(),
  version: z.int(),
  // UTCのISO 8601。nullは未完了。
  completedAt: z.string().nullable(),
  eventTitle: z.string().nullable(),
});

export type Todo = z.infer<typeof todoSchema>;

export const todosResponseSchema = z.object({ todos: z.array(todoSchema) });

export type TodosResponse = z.infer<typeof todosResponseSchema>;

export const completedTodosResponseSchema = z.object({
  todos: z.array(todoSchema),
  // 続きを読むときに、そのまま送り返す。nullなら続きはない。
  nextCursor: z.string().nullable(),
});

export type CompletedTodosResponse = z.infer<
  typeof completedTodosResponseSchema
>;

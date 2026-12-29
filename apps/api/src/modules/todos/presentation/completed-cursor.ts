import { z } from "zod";
import type { CompletedPosition } from "../application/todo-repository";

const CURSOR = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z)_(.+)$/;
const error = "続きの位置が正しくありません";

export const formatCompletedCursor = ({ completedAt, id }: CompletedPosition) =>
  `${completedAt}_${id}`;

function parseCompletedCursor(value: string): CompletedPosition | undefined {
  const [, completedAt, id] = CURSOR.exec(value) ?? [];
  if (!completedAt || !id) return undefined;
  const time = new Date(completedAt);
  // 2月30日のような日時は翌月にずれるので、文字列に戻して比べる。
  if (Number.isNaN(time.getTime()) || time.toISOString() !== completedAt) {
    return undefined;
  }
  return { completedAt, id };
}

export const completedTodosQuerySchema = z.object({
  cursor: z
    .string({ error })
    .transform((value, context) => {
      const position = parseCompletedCursor(value);
      if (position) return position;
      context.addIssue({ code: "custom", message: error });
      return z.NEVER;
    })
    .optional(),
});

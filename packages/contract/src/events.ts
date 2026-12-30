import {
  checkEvent,
  EVENT_LOCATION_MAX_LENGTH,
  EVENT_MAX_DAYS,
  EVENT_NOTE_MAX_LENGTH,
  EVENT_RANGE_MAX_DAYS,
  EVENT_TITLE_MAX_LENGTH,
  type EventDraft,
  type EventProblem,
  isEventRange,
  isLocalDate,
  RECURRENCES,
} from "@lifelog/domain";
import { z } from "zod";

const labels: Record<keyof EventDraft, string> = {
  title: "予定名",
  memberId: "メンバー",
  startDate: "開始日",
  endDate: "終了日",
  startTime: "開始時刻",
  endTime: "終了時刻",
  location: "場所",
  note: "メモ",
  recurrence: "繰り返し",
  recurrenceUntil: "繰り返しの終了日",
};

const maxLengths: Partial<Record<keyof EventDraft, number>> = {
  title: EVENT_TITLE_MAX_LENGTH,
  location: EVENT_LOCATION_MAX_LENGTH,
  note: EVENT_NOTE_MAX_LENGTH,
};

/** APIと画面が同じ文言を使う。 */
export function eventProblemMessage(
  path: keyof EventDraft,
  reason: EventProblem,
): string {
  const label = labels[path];
  switch (reason) {
    case "empty":
    case "missing":
      return `${label}を入力してください`;
    case "too_long":
      return `${label}は${maxLengths[path]}文字以内で入力してください`;
    case "invalid_date":
    case "invalid_time":
      return `${label}を正しく入力してください`;
    case "before_start":
      return `${label}は開始日以降にしてください`;
    case "not_after_start":
      return "終了時刻は開始時刻より後にしてください";
    case "period_too_long":
      return `予定の期間は${EVENT_MAX_DAYS}日以内にしてください`;
    case "not_member":
      return "グループのメンバーを選んでください";
  }
}

// 型が違うときの理由。
const text = (path: keyof EventDraft, reason: EventProblem) =>
  z.string({ error: eventProblemMessage(path, reason) });

const draftFields = z.object({
  title: text("title", "empty"),
  memberId: text("memberId", "not_member").nullable(),
  startDate: text("startDate", "invalid_date"),
  endDate: text("endDate", "invalid_date"),
  startTime: text("startTime", "invalid_time").nullable(),
  endTime: text("endTime", "invalid_time").nullable(),
  location: z.string({ error: "場所を正しく入力してください" }).nullable(),
  note: z.string({ error: "メモを正しく入力してください" }).nullable(),
  recurrence: z.enum(RECURRENCES, { error: "繰り返しを選んでください" }),
  recurrenceUntil: text("recurrenceUntil", "invalid_date").nullable(),
});

// 画面と同じ規則で確かめ、整えた値にする。
function check<T extends EventDraft>(input: T, context: z.RefinementCtx) {
  const result = checkEvent(input);
  if (result.ok) return { ...input, ...result.value };
  for (const { path, reason } of result.errors) {
    context.addIssue({
      code: "custom",
      path: [path],
      message: eventProblemMessage(path, reason),
    });
  }
  return z.NEVER;
}

export const eventDraftSchema = draftFields.transform(check);

export const updateEventRequestSchema = draftFields
  .extend({ version: z.int({ error: "読み込み直してください" }) })
  .transform(check);

export const eventSchema = draftFields.extend({
  id: z.string(),
  version: z.int(),
});

export type Event = z.infer<typeof eventSchema>;

export const eventsResponseSchema = z.object({ events: z.array(eventSchema) });

export type EventsResponse = z.infer<typeof eventsResponseSchema>;

const queryDate = (name: string) => {
  const error = `${name}を正しく指定してください`;
  return z.string({ error }).refine(isLocalDate, { error });
};

export const eventsQuerySchema = z
  .object({ from: queryDate("開始日"), to: queryDate("終了日") })
  .refine(
    // 日付そのものの誤りは、それぞれの項目で知らせる。
    ({ from, to }) =>
      !isLocalDate(from) || !isLocalDate(to) || isEventRange(from, to),
    {
      path: ["to"],
      error: `期間は開始日から${EVENT_RANGE_MAX_DAYS}日以内で指定してください`,
    },
  );

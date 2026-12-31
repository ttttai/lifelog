import { addDays, daysBetween, earlierDate, laterDate } from "../calendar/days";
import type { LocalDate } from "../calendar/month-grid";
import type { EventDraft, Recurrence } from "./event-rules";
import { type Occurrence, occurrencesBetween } from "./occurrences";

// 続く2回の開始日が、これより離れることはない。毎月31日は1か月、うるう日の毎年は
// 3年飛ぶことがある。
const LONGEST_GAP_DAYS: Record<Exclude<Recurrence, "none">, number> = {
  daily: 1,
  weekly: 7,
  monthly: 62,
  yearly: 4 * 366,
};

/**
 * fromからtoまで（両端を含む）にかかる回のうち、今日より前に終わる最後の回と、
 * 今日か、今日より後に終わる最初の回。
 */
export function nearestOccurrences(
  event: Pick<
    EventDraft,
    "startDate" | "endDate" | "recurrence" | "recurrenceUntil"
  >,
  { from, to, today }: { from: LocalDate; to: LocalDate; today: LocalDate },
): { previous: Occurrence | undefined; next: Occurrence | undefined } {
  const { startDate, endDate, recurrence, recurrenceUntil } = event;
  if (recurrence === "none") {
    const [only] = occurrencesBetween(event, from, to);
    return only && only.endDate < today
      ? { previous: only, next: undefined }
      : { previous: undefined, next: only };
  }

  // 毎日の予定が何年も続いていても、すべての回は数えない。
  const gap = LONGEST_GAP_DAYS[recurrence];

  const lastEnded = addDays(today, -1 - daysBetween(startDate, endDate));
  const lastStart = earlierDate(
    earlierDate(to, lastEnded),
    recurrenceUntil ?? to,
  );
  const nextFrom = laterDate(from, today);
  return {
    previous: occurrencesBetween(
      event,
      laterDate(from, addDays(lastStart, -gap)),
      lastStart,
    ).at(-1),
    next: occurrencesBetween(
      event,
      nextFrom,
      earlierDate(to, addDays(laterDate(nextFrom, startDate), gap)),
    )[0],
  };
}

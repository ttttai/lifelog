import {
  CALENDAR_RANGE_MAX_DAYS,
  isCalendarRange,
  isLocalDate,
} from "@lifelog/domain";
import { z } from "zod";

export const queryDate = (name: string) => {
  const error = `${name}を正しく指定してください`;
  return z.string({ error }).refine(isLocalDate, { error });
};

/** カレンダーに出すものを読む期間。両端の日を含む。 */
export const dateRangeQuerySchema = z
  .object({ from: queryDate("開始日"), to: queryDate("終了日") })
  .refine(
    // 日付そのものの誤りは、それぞれの項目で知らせる。
    ({ from, to }) =>
      !isLocalDate(from) || !isLocalDate(to) || isCalendarRange(from, to),
    {
      path: ["to"],
      error: `期間は開始日から${CALENDAR_RANGE_MAX_DAYS}日以内で指定してください`,
    },
  );

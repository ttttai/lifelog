import {
  type DailyReport,
  dailyReport,
  dailyReportRanges,
  reportWeeks,
  todayInJapan,
  type WeeklyReport,
  weeklyReport,
} from "@lifelog/domain";
import type { Clock } from "../../../shared/application/clock";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { ReportSource } from "./report-source";

type Deps = { reportSource: ReportSource; clock: Clock };

/** 今日を含む週のまとめと、次の週の予定。 */
export async function buildWeeklyReport(
  { reportSource, clock }: Deps,
  access: GroupAccess,
): Promise<WeeklyReport> {
  const today = todayInJapan(clock.now());
  const { last, current, next } = reportWeeks(today);
  const [members, entries, events, todos] = await Promise.all([
    reportSource.listMembers(access),
    reportSource.listEntries(access, { from: last.from, to: current.to }),
    reportSource.listEvents(access, next),
    reportSource.listDueTodos(access, next),
  ]);
  return weeklyReport({ today, members, entries, events, todos });
}

/** 今日の予定も、締切が近いTodoもなければundefined。 */
export async function buildDailyReport(
  { reportSource, clock }: Deps,
  access: GroupAccess,
): Promise<DailyReport | undefined> {
  const today = todayInJapan(clock.now());
  const ranges = dailyReportRanges(today);
  const [members, events, todos] = await Promise.all([
    reportSource.listMembers(access),
    reportSource.listEvents(access, ranges.events),
    reportSource.listDueTodos(access, ranges.todos),
  ]);
  return dailyReport({ today, members, events, todos });
}

import type { DailyReport, WeeklyReport } from "@lifelog/domain";

/** 送り先は、作るときに決める。送れなければ例外を投げる。 */
export interface LineMessenger {
  pushWeekly(report: WeeklyReport): Promise<void>;
  pushDaily(report: DailyReport): Promise<void>;
}

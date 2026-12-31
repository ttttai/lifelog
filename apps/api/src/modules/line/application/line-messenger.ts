import type { DailyReport, WeeklyReport } from "@lifelog/domain";

/** 送れなければ例外を投げる。 */
export interface LineMessenger {
  pushWeekly(
    lineGroupId: string,
    report: WeeklyReport,
    appUrl: string,
  ): Promise<void>;
  pushDaily(
    lineGroupId: string,
    report: DailyReport,
    appUrl: string,
  ): Promise<void>;
  reply(replyToken: string, text: string): Promise<void>;
}

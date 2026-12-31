import type { Clock } from "../../../shared/application/clock";
import {
  type MembershipLookup,
  verifyGroupAccess,
} from "../../../shared/application/group-access";
import type { LineMessenger } from "./line-messenger";
import type { ReportSource } from "./report-source";
import { buildDailyReport, buildWeeklyReport } from "./reports";

/** 設定で決めたグループの記録を送る。毎朝のカードは、載せるものがなければ送らない。 */
export async function sendReport(
  deps: {
    memberships: MembershipLookup;
    lineMessenger: LineMessenger;
    reportSource: ReportSource;
    clock: Clock;
  },
  kind: "weekly" | "daily",
  groupId: string,
): Promise<void> {
  // ログインした人がいないので、グループの最初のメンバーとして読む。
  const userId = await deps.memberships.findFirstUserId(groupId);
  if (!userId) throw new Error("LIFELOG_GROUP_IDのグループが見つかりません");
  const access = await verifyGroupAccess(deps, { userId, groupId });

  if (kind === "weekly") {
    await deps.lineMessenger.pushWeekly(await buildWeeklyReport(deps, access));
    return;
  }
  const report = await buildDailyReport(deps, access);
  if (report) await deps.lineMessenger.pushDaily(report);
}

import type { LineReportKind } from "@lifelog/contract";
import { AppError } from "../../../shared/application/app-error";
import type { Clock } from "../../../shared/application/clock";
import {
  type GroupAccess,
  type MembershipLookup,
  verifyGroupAccess,
} from "../../../shared/application/group-access";
import type { LineLink, LineLinkRepository } from "./line-link-repository";
import type { LineMessenger } from "./line-messenger";
import type { ReportSource } from "./report-source";
import { buildDailyReport, buildWeeklyReport } from "./reports";

type Deps = {
  lineLinks: LineLinkRepository;
  lineMessenger?: LineMessenger;
  reportSource: ReportSource;
  clock: Clock;
};

/** つながっているすべてのグループに送る。失敗したグループは飛ばし、送り直さない。 */
export async function sendReports(
  deps: Deps & { memberships: MembershipLookup },
  kind: LineReportKind,
): Promise<void> {
  const { lineMessenger } = deps;
  if (!lineMessenger) return;
  for (const link of await deps.lineLinks.listConnected()) {
    try {
      const access = await verifyGroupAccess(deps, link);
      await send({ ...deps, lineMessenger }, access, link, kind);
    } catch (error) {
      console.error("LINEへの通知に失敗しました", error);
    }
  }
}

/** 設定の画面から試しに送る。載せるものがなければ、送らずにfalseを返す。 */
export async function sendReportNow(
  deps: Deps,
  access: GroupAccess,
  kind: LineReportKind,
): Promise<boolean> {
  const { lineMessenger } = deps;
  const link = await deps.lineLinks.find(access);
  if (!lineMessenger || !link) throw new AppError("not_found");
  return send({ ...deps, lineMessenger }, access, link, kind);
}

async function send(
  deps: Deps & { lineMessenger: LineMessenger },
  access: GroupAccess,
  { lineGroupId, appUrl }: LineLink,
  kind: LineReportKind,
): Promise<boolean> {
  if (kind === "weekly") {
    const report = await buildWeeklyReport(deps, access);
    await deps.lineMessenger.pushWeekly(lineGroupId, report, appUrl);
    return true;
  }
  const report = await buildDailyReport(deps, access);
  if (!report) return false;
  await deps.lineMessenger.pushDaily(lineGroupId, report, appUrl);
  return true;
}

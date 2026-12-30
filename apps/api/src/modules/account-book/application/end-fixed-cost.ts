import {
  type FixedCost,
  type FixedCostEnd,
  fixedCostProblemMessage,
} from "@lifelog/contract";
import { endMonthProblem } from "@lifelog/domain";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import { findFixedCostVersion } from "./find-fixed-cost-version";
import type { FixedCostRepository } from "./fixed-cost-repository";
import { toFixedCostResponse } from "./to-fixed-cost-response";

/** 最後の月を決める。nullなら取り消す。 */
export async function endFixedCost(
  deps: { fixedCosts: FixedCostRepository },
  access: GroupAccess,
  fixedCostId: string,
  { version, endMonth }: FixedCostEnd & { version: number },
): Promise<FixedCost> {
  // 始まる月は、versionが同じ間は変わらない。
  const cost = await findFixedCostVersion(deps, access, fixedCostId, version);
  const reason = endMonthProblem(cost, endMonth);
  if (reason) {
    const path = "endMonth";
    throw new AppError("validation_failed", [
      { path, message: fixedCostProblemMessage(path, reason) },
    ]);
  }

  const updated = await deps.fixedCosts.setEndMonth(
    access,
    fixedCostId,
    version,
    endMonth,
  );
  if (updated) return toFixedCostResponse(updated);
  await findFixedCostVersion(deps, access, fixedCostId, version);
  // versionは戻らないので、ここには来ない。
  throw new AppError("version_conflict");
}

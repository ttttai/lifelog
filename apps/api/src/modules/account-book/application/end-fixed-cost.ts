import {
  type FixedCostEnd,
  type FixedCost as FixedCostResponse,
  fixedCostProblemMessage,
} from "@lifelog/contract";
import { endMonthProblem, type FixedCost } from "@lifelog/domain";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import { acceptRepeatedUpdate } from "../../../shared/application/repeated-save";
import { findFixedCost } from "./find-fixed-cost";
import type { FixedCostRepository } from "./fixed-cost-repository";
import { toFixedCostResponse } from "./to-fixed-cost-response";

/** 最後の月を決める。nullなら取り消す。 */
export async function endFixedCost(
  deps: { fixedCosts: FixedCostRepository },
  access: GroupAccess,
  fixedCostId: string,
  { version, endMonth }: FixedCostEnd & { version: number },
): Promise<FixedCostResponse> {
  const answerForOtherVersion = (current: FixedCost) =>
    toFixedCostResponse(
      acceptRepeatedUpdate(current, version, current.endMonth === endMonth),
    );

  // 始まる月は、versionが同じ間は変わらない。
  const cost = await findFixedCost(deps, access, fixedCostId);
  if (cost.version !== version) return answerForOtherVersion(cost);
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
  // versionのほかに、断られる理由はない。
  return answerForOtherVersion(await findFixedCost(deps, access, fixedCostId));
}

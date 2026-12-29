import type { FixedCost } from "@lifelog/domain";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { FixedCostRepository } from "./fixed-cost-repository";

/** 画面が読み込んだときのままの固定費を返す。消えたか、変わっていれば断る。 */
export async function findFixedCostVersion(
  deps: { fixedCosts: FixedCostRepository },
  access: GroupAccess,
  fixedCostId: string,
  version: number,
): Promise<FixedCost> {
  const cost = await deps.fixedCosts.find(access, fixedCostId);
  if (!cost) throw new AppError("not_found");
  if (cost.version !== version) throw new AppError("version_conflict");
  return cost;
}

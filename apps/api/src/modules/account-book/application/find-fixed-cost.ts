import type { FixedCost } from "@lifelog/domain";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { FixedCostRepository } from "./fixed-cost-repository";

export async function findFixedCost(
  deps: { fixedCosts: FixedCostRepository },
  access: GroupAccess,
  fixedCostId: string,
): Promise<FixedCost> {
  const cost = await deps.fixedCosts.find(access, fixedCostId);
  if (!cost) throw new AppError("not_found");
  return cost;
}

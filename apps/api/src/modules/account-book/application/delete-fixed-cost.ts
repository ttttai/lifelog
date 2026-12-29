import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { FixedCostRepository } from "./fixed-cost-repository";

export async function deleteFixedCost(
  deps: { fixedCosts: FixedCostRepository },
  access: GroupAccess,
  fixedCostId: string,
): Promise<void> {
  if (!(await deps.fixedCosts.delete(access, fixedCostId))) {
    throw new AppError("not_found");
  }
}

import type { FixedCostsResponse } from "@lifelog/contract";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { FixedCostRepository } from "./fixed-cost-repository";
import { toFixedCostResponse } from "./to-fixed-cost-response";

export async function listFixedCosts(
  deps: { fixedCosts: FixedCostRepository },
  access: GroupAccess,
): Promise<FixedCostsResponse> {
  const fixedCosts = await deps.fixedCosts.list(access);
  return { fixedCosts: fixedCosts.map(toFixedCostResponse) };
}

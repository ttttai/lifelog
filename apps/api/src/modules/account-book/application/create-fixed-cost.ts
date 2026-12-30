import type { FixedCost, FixedCostDraft } from "@lifelog/contract";
import { revisionOf } from "@lifelog/domain";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { FixedCostRepository } from "./fixed-cost-repository";
import { toFixedCostResponse } from "./to-fixed-cost-response";
import { transactionRefusal } from "./transaction-refusal";
import type { TransactionRepository } from "./transaction-repository";

export async function createFixedCost(
  deps: {
    fixedCosts: FixedCostRepository;
    transactions: TransactionRepository;
  },
  access: GroupAccess,
  draft: FixedCostDraft,
): Promise<FixedCost> {
  const revision = revisionOf(
    draft,
    draft.startMonth,
    await deps.transactions.listMemberIds(access),
  );
  const created =
    revision &&
    (await deps.fixedCosts.create(access, { name: draft.name, revision }));
  if (created) return toFixedCostResponse(created);
  throw await transactionRefusal(
    deps,
    access,
    { ...draft, kind: "expense" },
    { splitRefused: !revision },
  );
}

import type {
  FixedCostDraft,
  FixedCost as FixedCostResponse,
  NewRecord,
} from "@lifelog/contract";
import { type FixedCost, isAsCreated, revisionOf } from "@lifelog/domain";
import type { GroupAccess } from "../../../shared/application/group-access";
import {
  acceptRepeatedUpdate,
  createOnce,
} from "../../../shared/application/repeated-save";
import { findFixedCost } from "./find-fixed-cost";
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
  { id, ...draft }: NewRecord<FixedCostDraft>,
): Promise<{ saved: FixedCostResponse; isNew: boolean }> {
  const { name } = draft;
  const revision = revisionOf(
    draft,
    draft.startMonth,
    await deps.transactions.listMemberIds(access),
  );
  const refusal = (currentCategoryId?: string) =>
    transactionRefusal(
      deps,
      access,
      { ...draft, kind: "expense" },
      { splitRefused: !revision, currentCategoryId },
    );

  // 始まる月も変わることがあるので、途中の月からの変更とは別に、履歴ごと置き換える。
  const replace = async ({ version, revisions }: FixedCost) => {
    // versionが1の間は、最初の内容しかない。
    const currentCategoryId = revisions[0]?.category.id;
    const replaced =
      revision &&
      (await deps.fixedCosts.update(access, id, version, {
        name,
        revision,
        keepsCategory: draft.categoryId === currentCategoryId,
        replacesAll: true,
      }));
    if (replaced) return replaced;
    const latest = await findFixedCost(deps, access, id);
    if (latest.version === version) throw await refusal(currentCategoryId);
    return acceptRepeatedUpdate(latest, version, isAsCreated(latest, draft));
  };

  const { saved, isNew } = await createOnce<FixedCost>({
    create: async () =>
      revision &&
      (await deps.fixedCosts.create(access, id, { name, revision })),
    find: () => deps.fixedCosts.find(access, id),
    isSame: (cost) => isAsCreated(cost, draft),
    replace,
    isIdTaken: () => deps.fixedCosts.isIdTaken(access, id),
    refusal,
  });
  return { saved: toFixedCostResponse(saved), isNew };
}

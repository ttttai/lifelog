import {
  type FixedCostChange,
  type FixedCostDraft,
  type FixedCostEnd,
  type FixedCost as FixedCostResponse,
  type FixedCostsResponse,
  fixedCostProblemMessage,
  type NewRecord,
} from "@lifelog/contract";
import {
  changesRevisions,
  effectiveMonthProblem,
  endMonthProblem,
  type FixedCost,
  isAlreadyChanged,
  isAsCreated,
  revisionAt,
  revisionOf,
  splitFrom,
} from "@lifelog/domain";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import {
  acceptRepeatedUpdate,
  createOnce,
} from "../../../shared/application/repeated-save";
import type { FixedCostRepository } from "./fixed-cost-repository";
import type { TransactionRepository } from "./transaction-repository";
import { transactionRefusal } from "./transactions";

export async function listFixedCosts(
  deps: { fixedCosts: FixedCostRepository },
  access: GroupAccess,
): Promise<FixedCostsResponse> {
  const fixedCosts = await deps.fixedCosts.list(access);
  return { fixedCosts: fixedCosts.map(toFixedCostResponse) };
}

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

export async function changeFixedCost(
  deps: {
    fixedCosts: FixedCostRepository;
    transactions: TransactionRepository;
  },
  access: GroupAccess,
  fixedCostId: string,
  { version, ...change }: FixedCostChange & { version: number },
): Promise<FixedCostResponse> {
  const answerForOtherVersion = (current: FixedCost) =>
    toFixedCostResponse(
      acceptRepeatedUpdate(current, version, isAlreadyChanged(current, change)),
    );

  // ここで読んだ内容から決めたことは、versionが同じ間は変わらない。
  const cost = await findFixedCost(deps, access, fixedCostId);
  if (cost.version !== version) return answerForOtherVersion(cost);
  const { effectiveMonth } = change;
  const reason = effectiveMonthProblem(cost, effectiveMonth);
  if (reason) {
    const path = "effectiveMonth";
    throw new AppError("validation_failed", [
      { path, message: fixedCostProblemMessage(path, reason) },
    ]);
  }

  const currentCategoryId = revisionAt(cost, effectiveMonth)?.category.id;
  const revision = revisionOf(
    change,
    effectiveMonth,
    await deps.transactions.listMemberIds(access),
  );
  const updated =
    revision &&
    (await deps.fixedCosts.update(access, fixedCostId, version, {
      name: change.name,
      revision: changesRevisions(cost, revision) ? revision : null,
      keepsCategory: change.categoryId === currentCategoryId,
    }));
  if (updated) return toFixedCostResponse(updated);

  // 変えられなかった理由を、読み直して調べる。
  const latest = await findFixedCost(deps, access, fixedCostId);
  if (latest.version !== version) return answerForOtherVersion(latest);
  throw await transactionRefusal(
    deps,
    access,
    { ...change, kind: "expense" },
    { splitRefused: !revision, currentCategoryId },
  );
}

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

export async function deleteFixedCost(
  deps: { fixedCosts: FixedCostRepository },
  access: GroupAccess,
  fixedCostId: string,
): Promise<void> {
  if (!(await deps.fixedCosts.delete(access, fixedCostId))) {
    throw new AppError("not_found");
  }
}

async function findFixedCost(
  deps: { fixedCosts: FixedCostRepository },
  access: GroupAccess,
  fixedCostId: string,
): Promise<FixedCost> {
  const cost = await deps.fixedCosts.find(access, fixedCostId);
  if (!cost) throw new AppError("not_found");
  return cost;
}

/** 分け方を、支出と同じ形にする。 */
const toFixedCostResponse = ({
  revisions,
  ...cost
}: FixedCost): FixedCostResponse => ({
  ...cost,
  revisions: revisions.map(({ splitMethod, ...revision }) => ({
    ...revision,
    split: splitFrom(splitMethod, revision.shares),
  })),
});

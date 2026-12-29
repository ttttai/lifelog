import {
  type FixedCostChange,
  type FixedCost as FixedCostResponse,
  fixedCostProblemMessage,
} from "@lifelog/contract";
import {
  changesRevisions,
  effectiveMonthProblem,
  type FixedCost,
  isAlreadyChanged,
  revisionAt,
  revisionOf,
} from "@lifelog/domain";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import { acceptRepeatedUpdate } from "../../../shared/application/repeated-save";
import { findFixedCost } from "./find-fixed-cost";
import type { FixedCostRepository } from "./fixed-cost-repository";
import { toFixedCostResponse } from "./to-fixed-cost-response";
import { transactionRefusal } from "./transaction-refusal";
import type { TransactionRepository } from "./transaction-repository";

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

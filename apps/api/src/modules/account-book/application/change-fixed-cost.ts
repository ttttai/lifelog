import {
  type FixedCost,
  type FixedCostChange,
  fixedCostProblemMessage,
} from "@lifelog/contract";
import {
  changesRevisions,
  effectiveMonthProblem,
  revisionAt,
} from "@lifelog/domain";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import { findFixedCostVersion } from "./find-fixed-cost-version";
import type { FixedCostRepository } from "./fixed-cost-repository";
import { revisionOf } from "./revision-of";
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
): Promise<FixedCost> {
  // ここで読んだ内容から決めたことは、versionが同じ間は変わらない。
  const cost = await findFixedCostVersion(deps, access, fixedCostId, version);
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
  await findFixedCostVersion(deps, access, fixedCostId, version);
  throw await transactionRefusal(
    deps,
    access,
    { ...change, kind: "expense" },
    { splitRefused: !revision, currentCategoryId },
  );
}

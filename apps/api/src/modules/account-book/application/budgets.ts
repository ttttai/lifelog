import {
  type Budget,
  type BudgetDraft,
  type BudgetsResponse,
  parseYearMonth,
} from "@lifelog/contract";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { BudgetRepository } from "./budget-repository";

type Deps = { budgets: BudgetRepository };

export async function listBudgets(
  deps: Deps,
  access: GroupAccess,
): Promise<BudgetsResponse> {
  return { budgets: await deps.budgets.list(access) };
}

/** その月から先の予算を決める。二人が続けて保存したら、後の内容が残る。 */
export async function saveBudget(
  deps: Deps,
  access: GroupAccess,
  monthText: string,
  draft: BudgetDraft,
): Promise<Budget> {
  // 画面で開けない月は、ないものとして扱う。
  const month = parseYearMonth(monthText);
  if (!month) throw new AppError("not_found");
  const saved = await deps.budgets.save(access, month, draft);
  // 相手がカテゴリを削除していた。
  if (!saved) throw new AppError("version_conflict");
  return saved;
}

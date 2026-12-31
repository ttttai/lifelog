import type { Budget, BudgetDraft, YearMonth } from "@lifelog/contract";
import type { GroupAccess } from "../../../shared/application/group-access";

export interface BudgetRepository {
  // 月の順に返す。
  list(access: GroupAccess): Promise<Budget[]>;
  // その月の内容を置き換え、後の月の予算を消す。
  // グループの支出のカテゴリでないものがあれば、何も変えずにundefinedを返す。
  save(
    access: GroupAccess,
    month: YearMonth,
    draft: BudgetDraft,
  ): Promise<Budget | undefined>;
}

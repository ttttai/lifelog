import type { MonthlyTotalsResponse } from "@lifelog/contract";
import { monthlyTotals } from "@lifelog/domain";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { FixedCostRepository } from "./fixed-cost-repository";
import { listAccountBook } from "./list-account-book";
import type { TransactionRepository } from "./transaction-repository";

/** 家計簿と同じ明細から数えるので、その月の家計簿の合計と同じになる。 */
export async function listMonthlyTotals(
  deps: {
    transactions: TransactionRepository;
    fixedCosts: FixedCostRepository;
  },
  access: GroupAccess,
  year: number,
): Promise<MonthlyTotalsResponse> {
  const [{ entries }, memberIds] = await Promise.all([
    listAccountBook(deps, access, {
      from: `${year}-01-01`,
      to: `${year}-12-31`,
    }),
    deps.transactions.listMemberIds(access),
  ]);
  return { months: monthlyTotals(entries, year, memberIds) };
}

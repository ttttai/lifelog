import { budgetDraftSchema } from "@lifelog/contract";
import { Hono } from "hono";
import type { GroupEnv } from "../../../shared/presentation/require-group-access";
import { validateJson } from "../../../shared/presentation/validate-json";
import type { BudgetRepository } from "../application/budget-repository";
import { listBudgets, saveBudget } from "../application/budgets";

// 認証と所属の確認は、app.tsがパスにまとめてかける。
export function budgetRoutes(deps: { budgets: BudgetRepository }) {
  return new Hono<GroupEnv>()
    .get("/:groupId/budgets", async (c) =>
      c.json(await listBudgets(deps, c.var.access)),
    )
    .put(
      "/:groupId/budgets/:month",
      validateJson(budgetDraftSchema),
      async (c) => {
        const month = c.req.param("month");
        const draft = c.req.valid("json");
        return c.json(await saveBudget(deps, c.var.access, month, draft));
      },
    );
}

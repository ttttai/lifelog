import {
  createTransactionRequestSchema,
  dateRangeQuerySchema,
  monthlyTotalsQuerySchema,
  recordSearchQuerySchema,
  updateTransactionRequestSchema,
} from "@lifelog/contract";
import { Hono } from "hono";
import type { Clock } from "../../../shared/application/clock";
import type { GroupEnv } from "../../../shared/presentation/require-group-access";
import {
  validateJson,
  validateQuery,
} from "../../../shared/presentation/validate-json";
import type { FixedCostRepository } from "../application/fixed-cost-repository";
import { listAccountBook } from "../application/list-account-book";
import { listMonthlyTotals } from "../application/list-monthly-totals";
import { searchAccountBook } from "../application/search-account-book";
import type { TransactionRepository } from "../application/transaction-repository";
import {
  createTransaction,
  deleteTransaction,
  getTransaction,
  updateTransaction,
} from "../application/transactions";

// 認証と所属の確認は、app.tsがパスにまとめてかける。
export function accountBookRoutes(deps: {
  transactions: TransactionRepository;
  fixedCosts: FixedCostRepository;
  clock: Clock;
}) {
  return new Hono<GroupEnv>()
    .get(
      "/:groupId/account-book",
      validateQuery(dateRangeQuerySchema),
      async (c) =>
        c.json(await listAccountBook(deps, c.var.access, c.req.valid("query"))),
    )
    .get(
      "/:groupId/account-book/search",
      validateQuery(recordSearchQuerySchema),
      async (c) =>
        c.json(
          await searchAccountBook(deps, c.var.access, c.req.valid("query")),
        ),
    )
    .get(
      "/:groupId/monthly-totals",
      validateQuery(monthlyTotalsQuerySchema),
      async (c) => {
        const { year } = c.req.valid("query");
        return c.json(await listMonthlyTotals(deps, c.var.access, year));
      },
    )
    .post(
      "/:groupId/transactions",
      validateJson(createTransactionRequestSchema),
      async (c) => {
        const input = c.req.valid("json");
        const { saved, isNew } = await createTransaction(
          deps,
          c.var.access,
          input,
        );
        return c.json(saved, isNew ? 201 : 200);
      },
    )
    .get("/:groupId/transactions/:transactionId", async (c) => {
      const transactionId = c.req.param("transactionId");
      return c.json(await getTransaction(deps, c.var.access, transactionId));
    })
    .put(
      "/:groupId/transactions/:transactionId",
      validateJson(updateTransactionRequestSchema),
      async (c) => {
        const transactionId = c.req.param("transactionId");
        const input = c.req.valid("json");
        return c.json(
          await updateTransaction(deps, c.var.access, transactionId, input),
        );
      },
    )
    .delete("/:groupId/transactions/:transactionId", async (c) => {
      const transactionId = c.req.param("transactionId");
      await deleteTransaction(deps, c.var.access, transactionId);
      return c.body(null, 204);
    });
}

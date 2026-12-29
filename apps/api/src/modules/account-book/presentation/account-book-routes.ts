import {
  createTransactionRequestSchema,
  dateRangeQuerySchema,
  updateTransactionRequestSchema,
} from "@lifelog/contract";
import { Hono } from "hono";
import type { GroupEnv } from "../../../shared/presentation/require-group-access";
import {
  validateJson,
  validateQuery,
} from "../../../shared/presentation/validate-json";
import { createTransaction } from "../application/create-transaction";
import { deleteTransaction } from "../application/delete-transaction";
import type { FixedCostRepository } from "../application/fixed-cost-repository";
import { getTransaction } from "../application/get-transaction";
import { listAccountBook } from "../application/list-account-book";
import type { TransactionRepository } from "../application/transaction-repository";
import { updateTransaction } from "../application/update-transaction";

// 認証と所属の確認は、app.tsがパスにまとめてかける。
export function accountBookRoutes(deps: {
  transactions: TransactionRepository;
  fixedCosts: FixedCostRepository;
}) {
  return new Hono<GroupEnv>()
    .get(
      "/:groupId/account-book",
      validateQuery(dateRangeQuerySchema),
      async (c) =>
        c.json(await listAccountBook(deps, c.var.access, c.req.valid("query"))),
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

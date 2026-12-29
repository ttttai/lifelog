import {
  changeFixedCostRequestSchema,
  createFixedCostRequestSchema,
  endFixedCostRequestSchema,
} from "@lifelog/contract";
import { Hono } from "hono";
import type { GroupEnv } from "../../../shared/presentation/require-group-access";
import { validateJson } from "../../../shared/presentation/validate-json";
import { changeFixedCost } from "../application/change-fixed-cost";
import { createFixedCost } from "../application/create-fixed-cost";
import { deleteFixedCost } from "../application/delete-fixed-cost";
import { endFixedCost } from "../application/end-fixed-cost";
import type { FixedCostRepository } from "../application/fixed-cost-repository";
import { listFixedCosts } from "../application/list-fixed-costs";
import type { TransactionRepository } from "../application/transaction-repository";

// 認証と所属の確認は、app.tsがパスにまとめてかける。
export function fixedCostRoutes(deps: {
  fixedCosts: FixedCostRepository;
  transactions: TransactionRepository;
}) {
  return new Hono<GroupEnv>()
    .get("/:groupId/fixed-costs", async (c) =>
      c.json(await listFixedCosts(deps, c.var.access)),
    )
    .post(
      "/:groupId/fixed-costs",
      validateJson(createFixedCostRequestSchema),
      async (c) => {
        const input = c.req.valid("json");
        const { saved, isNew } = await createFixedCost(
          deps,
          c.var.access,
          input,
        );
        return c.json(saved, isNew ? 201 : 200);
      },
    )
    .put(
      "/:groupId/fixed-costs/:fixedCostId",
      validateJson(changeFixedCostRequestSchema),
      async (c) => {
        const fixedCostId = c.req.param("fixedCostId");
        const input = c.req.valid("json");
        return c.json(
          await changeFixedCost(deps, c.var.access, fixedCostId, input),
        );
      },
    )
    .put(
      "/:groupId/fixed-costs/:fixedCostId/end",
      validateJson(endFixedCostRequestSchema),
      async (c) => {
        const fixedCostId = c.req.param("fixedCostId");
        const input = c.req.valid("json");
        return c.json(
          await endFixedCost(deps, c.var.access, fixedCostId, input),
        );
      },
    )
    .delete("/:groupId/fixed-costs/:fixedCostId", async (c) => {
      const fixedCostId = c.req.param("fixedCostId");
      await deleteFixedCost(deps, c.var.access, fixedCostId);
      return c.body(null, 204);
    });
}

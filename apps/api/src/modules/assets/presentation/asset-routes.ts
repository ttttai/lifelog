import {
  assetAccountRequestSchema,
  assetRecordRequestSchema,
} from "@lifelog/contract";
import { Hono } from "hono";
import type { GroupEnv } from "../../../shared/presentation/require-group-access";
import { validateJson } from "../../../shared/presentation/validate-json";
import type { AssetRepository } from "../application/asset-repository";
import {
  createAssetAccount,
  deleteAssetAccount,
  deleteAssetRecord,
  listAssets,
  saveAssetRecord,
  updateAssetAccount,
} from "../application/assets";

// 認証と所属の確認は、app.tsがパスにまとめてかける。
export function assetRoutes(deps: { assets: AssetRepository }) {
  return new Hono<GroupEnv>()
    .get("/:groupId/assets", async (c) =>
      c.json(await listAssets(deps, c.var.access)),
    )
    .post(
      "/:groupId/asset-accounts",
      validateJson(assetAccountRequestSchema),
      async (c) => {
        const draft = c.req.valid("json");
        return c.json(await createAssetAccount(deps, c.var.access, draft), 201);
      },
    )
    .put(
      "/:groupId/asset-accounts/:accountId",
      validateJson(assetAccountRequestSchema),
      async (c) => {
        const accountId = c.req.param("accountId");
        const draft = c.req.valid("json");
        return c.json(
          await updateAssetAccount(deps, c.var.access, accountId, draft),
        );
      },
    )
    .delete("/:groupId/asset-accounts/:accountId", async (c) => {
      const accountId = c.req.param("accountId");
      await deleteAssetAccount(deps, c.var.access, accountId);
      return c.body(null, 204);
    })
    .put(
      "/:groupId/asset-records/:month",
      validateJson(assetRecordRequestSchema),
      async (c) => {
        const month = c.req.param("month");
        const { balances } = c.req.valid("json");
        return c.json(
          await saveAssetRecord(deps, c.var.access, month, balances),
        );
      },
    )
    .delete("/:groupId/asset-records/:month", async (c) => {
      await deleteAssetRecord(deps, c.var.access, c.req.param("month"));
      return c.body(null, 204);
    });
}

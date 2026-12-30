import {
  categoriesQuerySchema,
  categoryOrderSchema,
  categoryVisibilitySchema,
  createCategoryRequestSchema,
  updateCategoryRequestSchema,
} from "@lifelog/contract";
import { Hono } from "hono";
import type { GroupEnv } from "../../../shared/presentation/require-group-access";
import {
  validateJson,
  validateQuery,
} from "../../../shared/presentation/validate-json";
import type { CategoryRepository } from "../application/category-repository";
import { createCategory } from "../application/create-category";
import { listCategories } from "../application/list-categories";
import { reorderCategories } from "../application/reorder-categories";
import { setCategoryHidden } from "../application/set-category-hidden";
import { updateCategory } from "../application/update-category";

// 認証と所属の確認は、app.tsがパスにまとめてかける。
export function categoryRoutes(deps: { categories: CategoryRepository }) {
  return (
    new Hono<GroupEnv>()
      .get(
        "/:groupId/categories",
        validateQuery(categoriesQuerySchema),
        async (c) => {
          const { kind } = c.req.valid("query");
          return c.json(await listCategories(deps, c.var.access, kind));
        },
      )
      .post(
        "/:groupId/categories",
        validateJson(createCategoryRequestSchema),
        async (c) => {
          const draft = c.req.valid("json");
          return c.json(await createCategory(deps, c.var.access, draft), 201);
        },
      )
      // 並び替えのパスは、:categoryIdより先に置く。
      .put(
        "/:groupId/categories/order",
        validateJson(categoryOrderSchema),
        async (c) => {
          const order = c.req.valid("json");
          return c.json(await reorderCategories(deps, c.var.access, order));
        },
      )
      .put(
        "/:groupId/categories/:categoryId",
        validateJson(updateCategoryRequestSchema),
        async (c) => {
          const categoryId = c.req.param("categoryId");
          const draft = c.req.valid("json");
          return c.json(
            await updateCategory(deps, c.var.access, categoryId, draft),
          );
        },
      )
      .put(
        "/:groupId/categories/:categoryId/visibility",
        validateJson(categoryVisibilitySchema),
        async (c) => {
          const categoryId = c.req.param("categoryId");
          const { hidden } = c.req.valid("json");
          return c.json(
            await setCategoryHidden(deps, c.var.access, categoryId, hidden),
          );
        },
      )
  );
}

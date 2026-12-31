import {
  categoriesQuerySchema,
  categoryOrderSchema,
  categoryVisibilitySchema,
  createCategoryRequestSchema,
  deleteCategoryQuerySchema,
  frequentCategoriesQuerySchema,
  updateCategoryRequestSchema,
} from "@lifelog/contract";
import { Hono } from "hono";
import type { Clock } from "../../../shared/application/clock";
import type { GroupEnv } from "../../../shared/presentation/require-group-access";
import {
  validateJson,
  validateQuery,
} from "../../../shared/presentation/validate-json";
import {
  createCategory,
  deleteCategory,
  getCategoryUsage,
  listCategories,
  listFrequentCategories,
  reorderCategories,
  setCategoryHidden,
  updateCategory,
} from "../application/categories";
import type { CategoryRepository } from "../application/category-repository";

// 認証と所属の確認は、app.tsがパスにまとめてかける。
export function categoryRoutes(deps: {
  categories: CategoryRepository;
  clock: Clock;
}) {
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
      .get(
        "/:groupId/categories/frequent",
        validateQuery(frequentCategoriesQuerySchema),
        async (c) => {
          const { kind } = c.req.valid("query");
          return c.json(await listFrequentCategories(deps, c.var.access, kind));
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
      .get("/:groupId/categories/:categoryId/usage", async (c) =>
        c.json(
          await getCategoryUsage(deps, c.var.access, c.req.param("categoryId")),
        ),
      )
      .delete(
        "/:groupId/categories/:categoryId",
        validateQuery(deleteCategoryQuerySchema),
        async (c) => {
          const categoryId = c.req.param("categoryId");
          const { moveTo } = c.req.valid("query");
          await deleteCategory(deps, c.var.access, categoryId, moveTo);
          return c.body(null, 204);
        },
      )
  );
}

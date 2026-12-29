import { createGroupRequestSchema } from "@lifelog/contract";
import { Hono } from "hono";
import type { MembershipLookup } from "../../../shared/application/group-access";
import type { GroupEnv } from "../../../shared/presentation/require-group-access";
import { validateJson } from "../../../shared/presentation/validate-json";
import { createGroup } from "../application/create-group";
import { getGroup } from "../application/get-group";
import type { GroupRepository } from "../application/group-repository";

// 認証と所属の確認は、app.tsがパスにまとめてかける。
export function groupRoutes(deps: {
  memberships: MembershipLookup;
  groups: GroupRepository;
}) {
  return new Hono<GroupEnv>()
    .post("/", validateJson(createGroupRequestSchema), async (c) => {
      const group = await createGroup(deps, {
        userId: c.var.user.id,
        ...c.req.valid("json"),
      });
      return c.json(group, 201);
    })
    .get("/:groupId", async (c) => c.json(await getGroup(deps, c.var.access)));
}

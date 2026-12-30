import {
  createGroupRequestSchema,
  renameGroupRequestSchema,
  renameMemberRequestSchema,
} from "@lifelog/contract";
import { Hono } from "hono";
import type { MembershipLookup } from "../../../shared/application/group-access";
import type { GroupEnv } from "../../../shared/presentation/require-group-access";
import { validateJson } from "../../../shared/presentation/validate-json";
import type { GroupRepository } from "../application/group-repository";
import {
  createGroup,
  getGroup,
  renameGroup,
  renameMember,
} from "../application/groups";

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
    .get("/:groupId", async (c) => c.json(await getGroup(deps, c.var.access)))
    .patch("/:groupId", validateJson(renameGroupRequestSchema), async (c) => {
      const { name } = c.req.valid("json");
      return c.json(await renameGroup(deps, c.var.access, name));
    })
    .patch(
      "/:groupId/members/me",
      validateJson(renameMemberRequestSchema),
      async (c) => {
        const { displayName } = c.req.valid("json");
        return c.json(await renameMember(deps, c.var.access, displayName));
      },
    );
}

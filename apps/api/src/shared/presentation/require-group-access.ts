import { createMiddleware } from "hono/factory";
import { AppError } from "../application/app-error";
import type { CurrentUser } from "../application/current-user";
import {
  type GroupAccess,
  type MembershipLookup,
  verifyGroupAccess,
} from "../application/group-access";

export type GroupEnv = {
  Variables: { user: CurrentUser; access: GroupAccess };
};

// requireUserより後にかける。
export function requireGroupAccess(deps: { memberships: MembershipLookup }) {
  return createMiddleware<GroupEnv>(async (c, next) => {
    const groupId = c.req.param("groupId");
    if (!groupId) throw new AppError("not_found");
    c.set(
      "access",
      await verifyGroupAccess(deps, { userId: c.var.user.id, groupId }),
    );
    await next();
  });
}

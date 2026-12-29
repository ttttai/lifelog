import type { MeResponse } from "@lifelog/contract";
import { Hono } from "hono";
import type { RequireUser } from "../../../shared/presentation/require-user";
import type { FindGroup } from "../application/find-group";

export function meRoutes(deps: {
  requireUser: RequireUser;
  findGroup: FindGroup;
}) {
  return new Hono().get("/", deps.requireUser, async (c) => {
    const { user } = c.var;
    const body: MeResponse = { user, group: await deps.findGroup(user.id) };
    return c.json(body);
  });
}

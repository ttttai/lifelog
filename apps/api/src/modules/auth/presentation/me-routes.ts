import type { MeResponse } from "@lifelog/contract";
import { Hono } from "hono";
import type { RequireUser } from "../../../shared/presentation/require-user";

export function meRoutes(deps: { requireUser: RequireUser }) {
  return new Hono().get("/", deps.requireUser, (c) => {
    const body: MeResponse = { user: c.var.user };
    return c.json(body);
  });
}

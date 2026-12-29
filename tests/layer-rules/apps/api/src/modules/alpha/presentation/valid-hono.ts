import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";

type HonoEnv = { Variables: { memberId: string } };

export const member = createMiddleware<HonoEnv>(async (c, next) => {
  c.set("memberId", c.req.header("x-member-id") ?? "");
  await next();
});

export const routes = new Hono<HonoEnv>()
  .use(member)
  .post("/", zValidator("json", {} as never), (c) =>
    c.json({ memberId: c.var.memberId }),
  );

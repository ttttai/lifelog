import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import { AppError } from "../application/app-error";
import type { CurrentUser } from "../application/current-user";

// 利用者の見分け方は、組み立てる側が渡す。
export function requireUser(
  identify: (c: Context) => Promise<CurrentUser | undefined>,
) {
  return createMiddleware<{ Variables: { user: CurrentUser } }>(
    async (c, next) => {
      const user = await identify(c);
      if (!user) throw new AppError("unauthenticated");
      c.set("user", user);
      await next();
    },
  );
}

export type RequireUser = ReturnType<typeof requireUser>;

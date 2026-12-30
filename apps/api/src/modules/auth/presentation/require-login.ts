import { createMiddleware } from "hono/factory";
import type { VerifyAccess } from "./access-login";
import { isLocalLoginUsable, readLocalLoginEmail } from "./local-login-cookie";

export type LoginEnv = { Variables: { loginEmail: string | undefined } };

/**
 * ログインしたメールアドレスを調べる。
 * 仮ログインを使える場所では、ログインしていなくても通す（ログインのAPIを呼べるように）。
 * それ以外では、Accessの署名がないリクエストをすべて断る。
 */
export function requireLogin(deps: {
  localLoginEnabled: boolean;
  verifyAccess: VerifyAccess;
}) {
  return createMiddleware<LoginEnv>(async (c, next) => {
    c.set(
      "loginEmail",
      isLocalLoginUsable(c, deps.localLoginEnabled)
        ? readLocalLoginEmail(c)
        : await deps.verifyAccess(c),
    );
    await next();
  });
}

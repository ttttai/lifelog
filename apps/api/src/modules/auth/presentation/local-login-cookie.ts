import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { CookieOptions } from "hono/utils/cookie";
import { findLocalLoginUser } from "../application/local-login";

const NAME = "lifelog_local_user";
const OPTIONS: CookieOptions = {
  httpOnly: true,
  sameSite: "Lax",
  path: "/api",
};
const LOCAL_HOSTNAMES = ["localhost", "127.0.0.1"];

// 仮ログインを使ってよいかは、必ずここで判断する。
export function isLocalLoginUsable(c: Context, enabled: boolean) {
  return enabled && LOCAL_HOSTNAMES.includes(new URL(c.req.url).hostname);
}

// 候補にないメールアドレスは、ログインしていないとみなす。
export function readLocalLoginEmail(c: Context) {
  return findLocalLoginUser(getCookie(c, NAME) ?? "")?.email;
}

export function writeLocalLoginCookie(c: Context, email: string) {
  setCookie(c, NAME, email, OPTIONS);
}

export function clearLocalLoginCookie(c: Context) {
  deleteCookie(c, NAME, OPTIONS);
}

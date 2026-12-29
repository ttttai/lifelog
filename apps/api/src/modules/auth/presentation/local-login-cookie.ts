import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { CookieOptions } from "hono/utils/cookie";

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

// 使えないときは、Cookieを読まない。
export function readLocalLoginEmail(c: Context, enabled: boolean) {
  return isLocalLoginUsable(c, enabled) ? getCookie(c, NAME) : undefined;
}

export function writeLocalLoginCookie(c: Context, email: string) {
  setCookie(c, NAME, email, OPTIONS);
}

export function clearLocalLoginCookie(c: Context) {
  deleteCookie(c, NAME, OPTIONS);
}

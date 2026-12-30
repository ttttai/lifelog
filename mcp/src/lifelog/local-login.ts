import type { Login } from "./access-login";
import { isLocal } from "./config";
import { LoginRefused, Unreachable } from "./errors";

/** 手元で動かしたLifeLogの、開発用のログインを使う。 */
export function localLogin(
  url: URL,
  email: string,
  fetch: typeof globalThis.fetch,
): Login {
  if (!isLocal(url)) {
    throw new Error("開発用のログインは、localhostだけで使えます");
  }
  let cookie: string | undefined;
  return {
    async headers() {
      cookie ??= await logIn(url, email, fetch);
      return { Cookie: cookie };
    },
  };
}

async function logIn(
  url: URL,
  email: string,
  fetch: typeof globalThis.fetch,
): Promise<string> {
  const response = await fetch(new URL("/api/local-login", url), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  }).catch(() => {
    throw new Unreachable();
  });
  const cookie = response.headers.getSetCookie()[0]?.split(";")[0];
  if (!response.ok || !cookie) throw new LoginRefused();
  return cookie;
}

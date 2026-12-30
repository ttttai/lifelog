import { cloudflareAccess } from "@hono/cloudflare-access";
import type { Context } from "hono";
import { AppError } from "../../../shared/application/app-error";

/** Cloudflare Accessの署名を確かめ、メールアドレスを返す。確かめられなければ例外を投げる。 */
export type VerifyAccess = (c: Context) => Promise<string>;

export type AccessConfig = { teamName?: string; aud?: string };

/** 公開鍵を中に持つので、リクエストごとに作らずに使い回す。 */
export function createAccessVerifier(config: AccessConfig): VerifyAccess {
  const teamName = config.teamName?.trim() ?? "";
  const aud = config.aud?.trim() ?? "";
  // cloudflareAccessは、AUDが空だとどのアプリの署名でも通すので、ここで断る。
  if (!/^[a-zA-Z0-9-]+$/.test(teamName) || aud === "") {
    return async () => {
      throw new AppError("unauthenticated");
    };
  }

  const verify = cloudflareAccess(teamName, aud);
  return async (c) => {
    // 断るときだけ応答が返る。英語の文なので使わず、ほかのAPIと同じエラーにそろえる。
    const denied = await verify(c, async () => {});
    if (denied) throw new AppError("unauthenticated");
    const email: unknown = c.get("accessPayload").email;
    // サービス用のトークンなどには、メールアドレスがない。
    if (typeof email !== "string" || email === "") {
      throw new AppError("unauthenticated");
    }
    return email;
  };
}

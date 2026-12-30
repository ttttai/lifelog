import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import worker from "../src/index";

export const LOCAL = "http://localhost:8787";

export type SendOptions = {
  method?: string;
  body?: unknown;
  cookie?: string;
  origin?: string;
  // nullは変数そのものがない状態。
  localLogin?: string | null;
  // 公開した環境のAccessの設定と、付ける署名。
  access?: { teamName?: string; aud?: string; token?: string };
  // 書き込みの順番を作りたいときに、DBを差し替える。
  db?: D1Database;
};

// index.tsの組み立てを含めて確かめるため、Workerの入口を直接呼ぶ。
export function send(path: string, options: SendOptions = {}) {
  const { method = "GET", body, cookie, origin = LOCAL, access } = options;
  const localLogin =
    options.localLogin === undefined ? "enabled" : options.localLogin;
  const headers = new Headers();
  if (body !== undefined) headers.set("Content-Type", "application/json");
  if (cookie) headers.set("Cookie", cookie);
  if (access?.token) headers.set("Cf-Access-Jwt-Assertion", access.token);
  return worker.fetch(
    new Request(`${origin}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    }) as Request<unknown, IncomingRequestCfProperties>,
    {
      ...env,
      DB: options.db ?? env.DB,
      ...(access && {
        ACCESS_TEAM_NAME: access.teamName,
        ACCESS_AUD: access.aud,
      }),
      ...(localLogin === null ? {} : { LOCAL_LOGIN: localLogin }),
    },
    createExecutionContext(),
  );
}

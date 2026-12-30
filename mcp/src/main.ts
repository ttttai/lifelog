import { execFile, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { z } from "zod";
import { accessLogin, type RunCommand } from "./lifelog/access-login";
import { createApi } from "./lifelog/api";
import { parseLifelogUrl } from "./lifelog/config";
import { localLogin } from "./lifelog/local-login";
import { createServer } from "./server";

// 標準出力はMCPの通信に使うので、ここから先で何も書かない。

// scripts/install.mjsが、まとめたファイルの隣に置く。
const configSchema = z.object({ url: z.string(), cloudflared: z.string() });

function readConfig() {
  // 開発では、登録したものを使わずに環境変数で指定する。
  const { LIFELOG_URL } = process.env;
  if (LIFELOG_URL) return { url: LIFELOG_URL, cloudflared: "cloudflared" };
  const file = new URL("config.json", import.meta.url);
  return configSchema.parse(JSON.parse(readFileSync(file, "utf8")));
}

function start() {
  const config = readConfig();
  const url = parseLifelogUrl(config.url);

  const run: RunCommand = (args) =>
    new Promise((resolve) => {
      execFile(config.cloudflared, args, (error, stdout, stderr) =>
        resolve({ ok: !error, stdout, stderr }),
      );
    });
  const startLogin = (args: string[]) =>
    new Promise<void>((resolve) => {
      spawn(config.cloudflared, args, { stdio: "ignore" })
        .on("exit", () => resolve())
        .on("error", () => resolve());
    });

  const { LIFELOG_LOCAL_EMAIL } = process.env;
  const login = LIFELOG_LOCAL_EMAIL
    ? localLogin(url, LIFELOG_LOCAL_EMAIL, fetch)
    : accessLogin(url, run, startLogin);
  const api = createApi(url, login, fetch);
  serveStdio(() => createServer(api));
}

try {
  start();
} catch {
  console.error(
    "LifeLogのMCPを始められません。リポジトリで pnpm mcp:install codex（または claude）を動かしてください",
  );
  process.exitCode = 1;
}

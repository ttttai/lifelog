import { execFile } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { expect, onTestFinished, test } from "vitest";
import { fakeLifelog } from "./fake-api";

const run = promisify(execFile);
const script = new URL("../scripts/install.mjs", import.meta.url).pathname;

/** ホームフォルダと、claude、cloudflaredを、偽のものにする。 */
function fakeMac() {
  const home = mkdtempSync(join(tmpdir(), "lifelog-mcp-"));
  onTestFinished(() => rmSync(home, { recursive: true, force: true }));
  const bin = join(home, "bin");
  const log = join(home, "log");
  mkdirSync(bin);
  writeFileSync(log, "");
  const command = (name: string, body: string) =>
    writeFileSync(
      join(bin, name),
      `#!/bin/sh\necho "${name} $*" >> "${log}"\n${body}\n`,
      { mode: 0o755 },
    );
  // 登録やログインが済んだかを、ファイルで覚える。
  command(
    "claude",
    `case "$2" in
      remove) rm "${home}/added" ;;
      add) test ! -f "${home}/added" && touch "${home}/added" ;;
    esac`,
  );
  command("codex", "");
  command(
    "cloudflared",
    `case "$2" in
      token) test -f "${home}/login" && echo aaa.bbb.ccc ;;
      login) touch "${home}/login" ;;
    esac`,
  );
  writeFileSync(
    join(bin, "node"),
    `#!/bin/sh\nexec "${process.execPath}" "$@"\n`,
    { mode: 0o755 },
  );
  const env = { HOME: home, PATH: `${bin}:/usr/bin:/bin` };
  return {
    home,
    env,
    log: () => readFileSync(log, "utf8").trim().split("\n"),
    clearLog: () => writeFileSync(log, ""),
    install: (agent: string, url?: string) =>
      run(process.execPath, [script, agent], {
        env: { ...env, ...(url ? { LIFELOG_URL: url } : {}) },
      }),
  };
}

test("登録してログインし、2回目はログインし直さない", {
  timeout: 60_000,
}, async () => {
  const lifelog = fakeLifelog();
  const tokens: unknown[] = [];
  const web = createServer(async (request, response) => {
    tokens.push(request.headers["cf-access-token"]);
    const reply = await lifelog.fetch(`http://localhost${request.url}`);
    response.writeHead(reply.status).end(await reply.text());
  });
  await new Promise<void>((resolve) => web.listen(0, "127.0.0.1", resolve));
  onTestFinished(() => void web.close());
  const url = `http://127.0.0.1:${(web.address() as AddressInfo).port}`;

  const mac = fakeMac();
  const { stdout } = await mac.install("claude", url);
  const folder = join(mac.home, ".lifelog-mcp");
  const server = join(folder, "server.mjs");
  const register = [
    "claude mcp remove --scope user lifelog",
    `claude mcp add --scope user lifelog -- ${join(mac.home, "bin/node")} ${server}`,
  ];
  expect(mac.log()).toEqual([
    ...register,
    `cloudflared access token --app=${url}`,
    `cloudflared access login --quiet --auto-close ${url}`,
  ]);
  expect(statSync(folder).mode & 0o777).toBe(0o700);
  expect(statSync(join(folder, "config.json")).mode & 0o777).toBe(0o600);
  expect(stdout).not.toContain("aaa.bbb.ccc");

  // 置いたファイルだけで動く。
  const client = new Client({ name: "test", version: "0.0.0" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [server],
      env: mac.env,
    }),
  );
  const result = await client.callTool({ name: "get_overview", arguments: {} });
  await client.close();
  expect(result.isError).not.toBe(true);
  expect(new Set(tokens)).toEqual(new Set(["aaa.bbb.ccc"]));

  // URLを渡さなくても、前のものを使う。Nodeの場所が変わっても使えるように、登録し直す。
  mac.clearLog();
  await mac.install("claude");
  expect(mac.log()).toEqual([
    ...register,
    `cloudflared access token --app=${url}`,
  ]);
});

test("使えないURLでは、何も置かない", async () => {
  const mac = fakeMac();
  await expect(
    mac.install("codex", "http://lifelog.example.com"),
  ).rejects.toMatchObject({
    stderr: expect.stringContaining("LifeLogのURL"),
  });
  expect(existsSync(join(mac.home, ".lifelog-mcp"))).toBe(false);
});

test("Codexだけに登録する", { timeout: 60_000 }, async () => {
  const mac = fakeMac();
  const { stdout } = await mac.install("codex", "https://lifelog.example.com");
  expect(mac.log().slice(0, 2)).toEqual([
    "codex mcp remove lifelog",
    `codex mcp add lifelog -- ${join(mac.home, "bin/node")} ${join(mac.home, ".lifelog-mcp/server.mjs")}`,
  ]);
  expect(mac.log().join()).not.toContain("claude");
  expect(stdout).toContain("Codexを開き直してください");
});

test("使うAIを選ばなければ、選び方を知らせて何も置かない", async () => {
  const mac = fakeMac();
  await expect(mac.install("")).rejects.toMatchObject({
    stderr: expect.stringContaining("pnpm mcp:install codex"),
  });
  expect(existsSync(join(mac.home, ".lifelog-mcp"))).toBe(false);
});

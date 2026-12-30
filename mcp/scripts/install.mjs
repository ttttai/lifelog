// MCPを1つのファイルにまとめてホームフォルダに置き、選んだAIに登録し、ログインする。
// もう一度動かすと、ファイルと登録を新しくする。
import { spawnSync } from "node:child_process";
import {
  accessSync,
  chmodSync,
  constants,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { parseLifelogUrl } from "../src/lifelog/config.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const FOLDER = join(homedir(), ".lifelog-mcp");
const SERVER = join(FOLDER, "server.mjs");
const CONFIG = join(FOLDER, "config.json");

// Codexのコマンドは、ChatGPTのアプリに入っていて、PATHにないことがある。
const CODEX_IN_APP =
  "/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS";
const AGENTS = {
  codex: { label: "Codex", scope: [], folders: [CODEX_IN_APP] },
  claude: { label: "Claude Code", scope: ["--scope", "user"], folders: [] },
};

function findCommand(name, folders = []) {
  for (const folder of [
    ...(process.env.PATH ?? "").split(delimiter),
    ...folders,
  ]) {
    // pnpmが用意したものは、作業フォルダと一緒に消えることがある。
    if (folder.includes("node_modules")) continue;
    const file = join(folder, name);
    try {
      accessSync(file, constants.X_OK);
      return file;
    } catch {
      // 次のフォルダを探す。
    }
  }
  throw new Error(
    `${name} が見つかりません。入れてから、もう一度動かしてください`,
  );
}

function findNode() {
  const node = findCommand("node");
  const { stdout } = spawnSync(node, ["--version"], { encoding: "utf8" });
  if (Number(/^v(\d+)/.exec(stdout)?.[1]) >= 22) return node;
  throw new Error("Node.js 22以上を入れてから、もう一度動かしてください");
}

async function askUrl() {
  if (process.env.LIFELOG_URL) return process.env.LIFELOG_URL;
  if (existsSync(CONFIG)) return JSON.parse(readFileSync(CONFIG, "utf8")).url;
  const terminal = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  const answer = await terminal.question("LifeLogのURL: ");
  terminal.close();
  return answer;
}

async function install() {
  const name = process.argv[2];
  if (!Object.hasOwn(AGENTS, name)) {
    throw new Error(
      "使うAIを付けて動かしてください: pnpm mcp:install codex、または pnpm mcp:install claude",
    );
  }
  const { label, scope, folders } = AGENTS[name];
  const agent = findCommand(name, folders);
  const cloudflared = findCommand("cloudflared");
  const node = findNode();
  const { origin } = parseLifelogUrl(await askUrl());

  await build({ root: ROOT, logLevel: "error" });
  mkdirSync(FOLDER, { recursive: true, mode: 0o700 });
  copyFileSync(join(ROOT, "dist/server.mjs"), SERVER);
  writeFileSync(CONFIG, JSON.stringify({ url: origin, cloudflared }), {
    mode: 0o600,
  });
  chmodSync(CONFIG, 0o600);
  console.log(`${SERVER} に置きました`);

  // Nodeの場所が変わっていることがあるので、登録し直す。初めてなら、消すものはない。
  spawnSync(agent, ["mcp", "remove", ...scope, "lifelog"]);
  const { status } = spawnSync(
    agent,
    ["mcp", "add", ...scope, "lifelog", "--", node, SERVER],
    { stdio: "inherit" },
  );
  if (status !== 0) throw new Error(`${label}に登録できませんでした`);

  // 証明は画面に出さない。
  const token = spawnSync(cloudflared, ["access", "token", `--app=${origin}`], {
    encoding: "utf8",
  });
  if (token.status !== 0 || token.stdout.trim() === "") {
    console.log("ブラウザでLifeLogにログインしてください");
    const { status } = spawnSync(
      cloudflared,
      ["access", "login", "--quiet", "--auto-close", origin],
      { stdio: ["inherit", "ignore", "inherit"] },
    );
    if (status !== 0) throw new Error("ログインできませんでした");
  }
  console.log(`使えるようになりました。${label}を開き直してください`);
}

try {
  await install();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}

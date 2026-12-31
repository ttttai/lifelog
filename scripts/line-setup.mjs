// LINEへの通知の設定。LINEのグループを調べ、見本のカードを送り、本番のWorkerに登録する。
// 途中でやめても、もう一度最初から動かせる。登録するまで、本番には何も起きない。
import { spawn, spawnSync } from "node:child_process";
import { Resolver } from "node:dns/promises";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";
import { parseLifelogUrl } from "../mcp/src/lifelog/config.ts";
import { startReceiver } from "./line-group-receiver.mjs";
import { sampleDaily, sampleWeekly } from "./line-sample-cards.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
// MCPの準備で保存した、アプリのURL。
const MCP_CONFIG = join(homedir(), ".lifelog-mcp/config.json");
const WEBHOOK = "/v2/bot/channel/webhook/endpoint";

const stop = new AbortController();
const { signal } = stop;

let muted = false;
const terminal = createInterface({
  input: process.stdin,
  output: new Writable({
    write(chunk, _encoding, done) {
      if (!muted) process.stdout.write(chunk);
      done();
    },
  }),
  terminal: true,
});
terminal.on("SIGINT", () => stop.abort(new Error("中止しました")));

const ask = async (question) =>
  (await terminal.question(question, { signal })).trim();

const confirm = async (question) =>
  (await ask(`${question} (y/N): `)).toLowerCase() === "y";

/** 入力した値を画面に出さない。 */
async function askSecret(question) {
  process.stdout.write(question);
  muted = true;
  try {
    return await ask("");
  } finally {
    muted = false;
    process.stdout.write("\n");
  }
}

function wrangler(args, input) {
  const { status, stdout } = spawnSync(
    "pnpm",
    ["--filter", "@lifelog/api", "exec", "wrangler", ...args],
    {
      cwd: ROOT,
      encoding: "utf8",
      input,
      stdio: [input === undefined ? "inherit" : "pipe", "pipe", "inherit"],
    },
  );
  if (status !== 0) {
    throw new Error(
      "wranglerが失敗しました。ログインしていなければ、pnpm --filter @lifelog/api exec wrangler login を動かしてください",
    );
  }
  return stdout;
}

/** 失敗したら例外を投げる。LINEの応答には送った内容が入ることがあるので、番号だけを出す。 */
const createLine =
  (token, options = { signal }) =>
  async (method, path, body) => {
    const response = await fetch(`https://api.line.me${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: body && JSON.stringify(body),
      ...options,
    });
    if (!response.ok) {
      throw Object.assign(
        new Error(`LINEに断られました（${path}、HTTP ${response.status}）`),
        { status: response.status },
      );
    }
    return response.json();
  };

async function askAppUrl() {
  const saved = existsSync(MCP_CONFIG)
    ? JSON.parse(readFileSync(MCP_CONFIG, "utf8")).url
    : undefined;
  return parseLifelogUrl(
    saved ?? (await ask("LifeLogのURL（「開く」で開くページ）: ")),
  ).origin;
}

async function chooseLifelogGroup() {
  const output = wrangler([
    "d1",
    "execute",
    "lifelog",
    "--remote",
    "--json",
    "--command",
    "SELECT id, name FROM groups ORDER BY created_at",
  ]);
  const groups = JSON.parse(output.slice(output.indexOf("[")))[0].results;
  if (groups.length === 0) throw new Error("LifeLogにグループがありません");
  if (groups.length === 1) return groups[0];
  groups.forEach(({ name }, index) => {
    console.log(`  ${index + 1}: ${name}`);
  });
  const chosen = groups[Number(await ask("通知するグループの番号: ")) - 1];
  if (!chosen) throw new Error("番号が違います");
  return chosen;
}

/** 手元のサーバーを、動かしている間だけインターネットから呼べるようにする。 */
async function openTunnel(origin) {
  const tunnel = spawn(
    "cloudflared",
    ["tunnel", "--config", "/dev/null", "--no-autoupdate", "--url", origin],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  const close = () => tunnel.kill();
  try {
    const url = await new Promise((resolve, reject) => {
      let log = "";
      tunnel.stderr.on("data", (chunk) => {
        log += chunk;
        const found = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(log);
        if (found && log.includes("Registered tunnel connection")) {
          resolve(found[0]);
        }
      });
      tunnel.once("error", () =>
        reject(
          new Error(
            "cloudflaredがありません。brew install cloudflared で入れてください",
          ),
        ),
      );
      tunnel.once("exit", () => reject(new Error("トンネルを開けません")));
      signal.addEventListener("abort", () => reject(signal.reason));
    });
    // 名前が引けるようになる前にLINEに教えると、しばらく失敗が続くことがある。
    const resolver = new Resolver();
    resolver.setServers(["1.1.1.1"]);
    for (let tries = 0; tries < 20; tries++) {
      await sleep(3000, undefined, { signal });
      const found = await resolver
        .resolve4(new URL(url).hostname)
        .catch(() => []);
      if (found.length > 0) return { url, close };
    }
    throw new Error("トンネルを開けません。少し待ってからやり直してください");
  } catch (error) {
    close();
    throw error;
  }
}

const currentWebhook = (line) =>
  line("GET", WEBHOOK).catch((error) => {
    if (error.status === 404) return undefined;
    throw error;
  });

async function waitUntilReachable(line, endpoint) {
  for (let tries = 0; tries < 12; tries++) {
    const { success } = await line("POST", "/v2/bot/channel/webhook/test", {
      endpoint,
    });
    if (success) return;
    await sleep(5000, undefined, { signal });
  }
  throw new Error("LINEからこのMacに届きません。やり直してください");
}

async function chooseLineGroup(line, waiting) {
  const refused = new Set();
  for (;;) {
    const id = [...waiting].find((each) => !refused.has(each));
    if (!id) {
      await sleep(500, undefined, { signal });
      continue;
    }
    const { groupName } = await line("GET", `/v2/bot/group/${id}/summary`);
    const { count } = await line("GET", `/v2/bot/group/${id}/members/count`);
    console.log(
      `\nLINEのグループ「${groupName}」（公式アカウントを除いて${count}人）`,
    );
    if (
      await confirm("このグループの全員に、家計と予定が届きます。よいですか？")
    ) {
      return { id, name: groupName };
    }
    refused.add(id);
    console.log("ほかのグループからの連絡を待っています。");
  }
}

/** LINEのグループのIDは、Webhookでしか知らされない。調べる間だけ、このMacで受け取る。 */
async function findLineGroup(token) {
  const line = createLine(token);
  const previous = await currentWebhook(line);
  if (
    previous?.endpoint &&
    !(await confirm(
      "この公式アカウントには、Webhook URLが設定されています。調べる間だけ差し替えて、終わったら戻します。よいですか？",
    ))
  ) {
    throw new Error("中止しました");
  }

  const groupIds = new Set();
  const receiver = await startReceiver((id) => groupIds.add(id));
  let tunnel;
  let replaced = false;
  try {
    console.log("準備しています（1分ほどかかります）");
    tunnel = await openTunnel(receiver.origin);
    const endpoint = `${tunnel.url}${receiver.path}`;
    await line("PUT", WEBHOOK, { endpoint });
    replaced = true;
    await waitUntilReachable(line, endpoint);

    if (!(await currentWebhook(line))?.active) {
      console.log(
        "\nLINE Developersコンソールの「Messaging API設定」で「Webhookの利用」をオンにしてください（待っています）",
      );
      while (!(await currentWebhook(line))?.active) {
        await sleep(3000, undefined, { signal });
      }
    }
    console.log(
      "\n通知を受け取るLINEのグループに、公式アカウントを招待してください。もう入っていれば、そのグループに何か1通送ってください（待っています）",
    );
    return await chooseLineGroup(line, groupIds);
  } finally {
    tunnel?.close();
    receiver.close();
    if (replaced && previous?.endpoint) {
      // 中止した後でも戻せるように、signalを使わない。
      await createLine(token, {})("PUT", WEBHOOK, {
        endpoint: previous.endpoint,
      });
    }
  }
}

async function sendSamples(line, to, appUrl) {
  const { module } = await runnerImport(
    join(ROOT, "apps/api/src/modules/line/infrastructure/flex-message.ts"),
    { root: ROOT, logLevel: "error" },
  );
  await line("POST", "/v2/bot/message/push", {
    to,
    messages: [
      module.weeklyMessage(sampleWeekly, appUrl),
      module.dailyMessage(sampleDaily, appUrl),
    ],
  });
}

async function setup() {
  const appUrl = await askAppUrl();
  console.log("LifeLogのグループを調べています");
  const lifelogGroup = await chooseLifelogGroup();
  console.log(`LifeLogのグループ「${lifelogGroup.name}」の記録を送ります`);

  const token = await askSecret(
    "\nチャネルアクセストークン（長期）を貼り付けてEnter（画面には出ません）: ",
  );
  const line = createLine(token);
  const { displayName } = await line("GET", "/v2/bot/info");
  console.log(`公式アカウント「${displayName}」を使います`);

  const lineGroup = await findLineGroup(token);
  await sendSamples(line, lineGroup.id, appUrl);
  console.log(`\n「${lineGroup.name}」に、架空の内容の見本を2枚送りました。`);
  if (
    !(await confirm(
      "見た目がよければ登録します。登録すると、毎週日曜21時と毎朝7時に実際の記録が届きます。登録しますか？",
    ))
  ) {
    console.log("登録しませんでした。もう一度動かすと、最初からやり直せます");
    return;
  }

  wrangler(
    ["secret", "bulk"],
    JSON.stringify({
      APP_URL: appUrl,
      LIFELOG_GROUP_ID: lifelogGroup.id,
      LINE_CHANNEL_ACCESS_TOKEN: token,
      LINE_GROUP_ID: lineGroup.id,
    }),
  );
  console.log("登録しました。次の7時か、日曜の21時から届きます");
}

try {
  await setup();
} catch (error) {
  console.error(
    `\n${signal.aborted ? "中止しました" : error instanceof Error ? error.message : error}`,
  );
  process.exitCode = 1;
} finally {
  terminal.close();
}

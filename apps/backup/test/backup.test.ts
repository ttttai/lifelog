import {
  createScheduledController,
  env,
  introspectWorkflow,
} from "cloudflare:test";
import { afterEach, expect, test, vi } from "vitest";
import apiConfig from "../../api/wrangler.jsonc?raw";
import worker from "../src/index";
import backupConfig from "../wrangler.jsonc?raw";

const SIGNED_URL =
  "https://dump.example.com/file.sql?signature=secret-signature";

afterEach(async () => {
  vi.restoreAllMocks();
  const { objects } = await env.BACKUP_BUCKET.list();
  await env.BACKUP_BUCKET.delete(objects.map(({ key }) => key));
});

function mockCloudflare({ dumpStatus = 200, readyAfter = 0 } = {}) {
  let polls = 0;
  return vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input, init) => {
      if (String(input) === SIGNED_URL) {
        return new Response("CREATE TABLE t (id);", { status: dumpStatus });
      }
      if (!String(init?.body).includes("current_bookmark")) {
        return Response.json({ result: { at_bookmark: "bookmark-1" } });
      }
      polls += 1;
      return Response.json({
        result:
          polls > readyAfter
            ? { signed_url: SIGNED_URL }
            : { status: "active" },
      });
    });
}

async function runScheduled() {
  await using introspector = await introspectWorkflow(env.BACKUP_WORKFLOW);
  await introspector.modifyAll(async (m) => {
    await m.disableRetryDelays();
  });
  await worker.scheduled(createScheduledController(), env);
  const instances = await introspector.get();
  expect(instances).toHaveLength(1);
  const instance = instances[0];
  if (!instance) throw new Error("Workflowsが始まっていません");
  await Promise.race([
    instance.waitForStatus("complete"),
    instance.waitForStatus("errored"),
  ]);
  const files = await env.BACKUP_BUCKET.list();
  return files.objects;
}

test("決まった時刻に、D1の内容をR2へ保存する", async () => {
  mockCloudflare();
  const files = await runScheduled();
  expect(files).toHaveLength(1);
  const key = files[0]?.key ?? "";
  expect(key).toMatch(/^d1\/\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z\.sql$/);
  expect(await (await env.BACKUP_BUCKET.get(key))?.text()).toBe(
    "CREATE TABLE t (id);",
  );
});

test("書き出しが終わるまで、調べ直す", async () => {
  mockCloudflare({ readyAfter: 2 });
  expect(await runScheduled()).toHaveLength(1);
});

test("ファイルを取り出せなければ、R2に何も残さない", async () => {
  mockCloudflare({ dumpStatus: 403 });
  expect(await runScheduled()).toHaveLength(0);
});

test("外からのリクエストには404だけを返す", async () => {
  const response = await worker.fetch();
  expect(response.status).toBe(404);
});

test("コピーするD1が、アプリのD1と同じ", () => {
  const id = /"(?:database_id|DATABASE_ID)":\s*"([^"]+)"/;
  expect(backupConfig.match(id)?.[1]).toBe(apiConfig.match(id)?.[1]);
});

import {
  WorkflowEntrypoint,
  type WorkflowEvent,
  type WorkflowStep,
} from "cloudflare:workers";
import { type ExportApi, findExport, startExport } from "./export-database";

// シークレットはwrangler.jsoncに書かないので、ここで型を足す。
export type BackupEnv = Env & { ACCOUNT_ID: string; D1_EXPORT_TOKEN: string };

/** D1の内容をR2にコピーする。失敗した所は、Workflowsがやり直す。 */
export class BackupWorkflow extends WorkflowEntrypoint<BackupEnv> {
  override async run(event: WorkflowEvent<unknown>, step: WorkflowStep) {
    const api: ExportApi = {
      accountId: this.env.ACCOUNT_ID,
      databaseId: this.env.DATABASE_ID,
      token: this.env.D1_EXPORT_TOKEN,
      fetch: (input, init) => fetch(input, init),
    };
    // やり直しても同じ名前になるように、始まった時刻を使う。
    const key = `d1/${event.timestamp.toISOString()}.sql`;

    const bookmark = await step.do("書き出しを始める", () => startExport(api));

    await step.do(
      "書き出しを待ち、R2に保存する",
      // 間隔を空けると、D1が書き出しを取り消す。
      { retries: { limit: 120, delay: "1 second", backoff: "constant" } },
      async () => {
        // ステップの戻り値は管理画面に残るので、ファイルのURLを返さず、ここで使い切る。
        const { url } = await findExport(api, bookmark);
        const dump = await fetch(url).catch(() => undefined);
        if (!dump?.ok) {
          throw new Error(
            `書き出したファイルを取り出せませんでした（HTTP ${dump?.status ?? "なし"}）`,
          );
        }
        await this.env.BACKUP_BUCKET.put(key, dump.body);
      },
    );
  }
}

export default {
  async scheduled(_controller, env) {
    await env.BACKUP_WORKFLOW.create();
  },
  // URLは作らないが、呼ばれても何も返さない。
  async fetch() {
    return new Response(null, { status: 404 });
  },
} satisfies ExportedHandler<BackupEnv>;

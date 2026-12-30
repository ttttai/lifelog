import type { CallToolResult } from "@modelcontextprotocol/server";
import { z } from "zod";
import {
  ApiError,
  LoginRefused,
  LoginRequired,
  Unreachable,
} from "../lifelog/errors";

const messages: Record<string, string> = {
  validation_failed: "入力に誤りがあります",
  not_found:
    "見つかりません。削除されたか、番号が違います。一覧で調べ直してください",
  version_conflict:
    "ほかの変更が先に保存されました。何も変えていないので、今の内容を読み直してください",
  id_taken: "同じ番号の記録がすでにあります",
  no_group:
    "グループに入っていません。LifeLogのアプリで、作るか参加してください",
};

/** AIに返す文にする。知らない例外の中身は、記録が入っているかもしれないので出さない。 */
export function errorMessage(error: unknown): string {
  if (error instanceof LoginRequired) {
    return "ブラウザでLifeLogにログインしてから、もう一度頼んでください";
  }
  if (error instanceof LoginRefused) {
    return "ログインの証明が使えなくなっています。LifeLogのリポジトリの mcp/README.md にある「ログインし直す」を見てください";
  }
  if (error instanceof Unreachable) {
    return "LifeLogにつながりません。ネットワークを確かめて、もう一度頼んでください";
  }
  if (error instanceof z.ZodError) {
    return error.issues.map(({ message }) => message).join("\n");
  }
  if (error instanceof ApiError) {
    const message = messages[error.code] ?? "LifeLogでエラーが起きました";
    return [
      message,
      ...error.fields.map(({ path, message }) => `${path}: ${message}`),
    ].join("\n");
  }
  console.error(error instanceof Error ? error.name : "unknown error");
  return "MCPでエラーが起きました";
}

export async function runTool(
  run: () => Promise<unknown>,
): Promise<CallToolResult> {
  try {
    const text = JSON.stringify(await run());
    return { content: [{ type: "text", text }] };
  } catch (error) {
    return {
      content: [{ type: "text", text: errorMessage(error) }],
      isError: true,
    };
  }
}

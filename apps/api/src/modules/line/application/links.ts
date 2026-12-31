import type { LineCodeResponse, LineStatusResponse } from "@lifelog/contract";
import { LINE_CODE_TTL_MS } from "@lifelog/domain";
import type { Clock } from "../../../shared/application/clock";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { LineCodes, LineLinkRepository } from "./line-link-repository";
import type { LineMessenger } from "./line-messenger";

/** LINEから届いたもののうち、使うもの。 */
export type LineEvent =
  | { type: "text"; lineGroupId: string; replyToken: string; text: string }
  | { type: "leave"; lineGroupId: string };

export async function getLineStatus(
  deps: { lineLinks: LineLinkRepository; lineMessenger?: LineMessenger },
  access: GroupAccess,
): Promise<LineStatusResponse> {
  if (!deps.lineMessenger) return { status: "unavailable" };
  const link = await deps.lineLinks.find(access);
  return { status: link ? "connected" : "disconnected" };
}

export async function issueLineCode(
  deps: { lineLinks: LineLinkRepository; lineCodes: LineCodes; clock: Clock },
  access: GroupAccess,
  appUrl: string,
): Promise<LineCodeResponse> {
  const { code, codeHash } = await deps.lineCodes.issue();
  const expiresAt = new Date(deps.clock.now().getTime() + LINE_CODE_TTL_MS);
  await deps.lineLinks.saveCode(access, { codeHash, expiresAt, appUrl });
  return { code, expiresAt: expiresAt.toISOString() };
}

/** 合言葉のほかの会話は、何もせずに捨てる。 */
export async function receiveLineEvent(
  deps: {
    lineLinks: LineLinkRepository;
    lineCodes: LineCodes;
    lineMessenger?: LineMessenger;
    clock: Clock;
  },
  event: LineEvent,
): Promise<void> {
  const { lineGroupId } = event;
  if (event.type === "leave") {
    await deps.lineLinks.deleteByLineGroup(lineGroupId);
    return;
  }
  const codeHash = await deps.lineCodes.hash(event.text);
  if (!codeHash) return;
  const connected = await deps.lineLinks.connect({
    codeHash,
    lineGroupId,
    now: deps.clock.now(),
  });
  try {
    await deps.lineMessenger?.reply(
      event.replyToken,
      connected
        ? "LifeLogとつながりました。毎週日曜の21時と、毎朝7時にお知らせします。"
        : "この合言葉は使えません。LifeLogの設定で、もう一度「つなぐ」を押してください。",
    );
  } catch (error) {
    // つながりは保存できているので、返事に失敗しても残りのイベントを続ける。
    console.error("LINEに返事を送れませんでした", error);
  }
}

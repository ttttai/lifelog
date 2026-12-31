import { AppError } from "../../../shared/application/app-error";
import type { LineMessenger } from "../application/line-messenger";
import { dailyMessage, type FlexMessage, weeklyMessage } from "./flex-message";

type Message = FlexMessage | { type: "text"; text: string };

/** トークンがなければundefinedを返し、LINEを使う機能を止める。 */
export function createLineMessenger(
  accessToken: string | undefined,
): LineMessenger | undefined {
  if (!accessToken) return undefined;

  const post = async (
    path: "push" | "reply",
    body: { messages: Message[] } & ({ to: string } | { replyToken: string }),
  ) => {
    const response = await fetch(`https://api.line.me/v2/bot/message/${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      // LINEの応答には送った内容が入ることがあるので、番号だけを残す。
      console.error(`LINEに送れませんでした（HTTP ${response.status}）`);
      throw new AppError("line_failed");
    }
  };

  return {
    pushWeekly: (to, report, appUrl) =>
      post("push", { to, messages: [weeklyMessage(report, appUrl)] }),
    pushDaily: (to, report, appUrl) =>
      post("push", { to, messages: [dailyMessage(report, appUrl)] }),
    reply: (replyToken, text) =>
      post("reply", { replyToken, messages: [{ type: "text", text }] }),
  };
}

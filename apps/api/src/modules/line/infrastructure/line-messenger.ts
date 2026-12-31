import type { LineMessenger } from "../application/line-messenger";
import { dailyMessage, type FlexMessage, weeklyMessage } from "./flex-message";

export function createLineMessenger({
  accessToken,
  lineGroupId,
  appUrl,
}: {
  accessToken: string;
  lineGroupId: string;
  appUrl: string;
}): LineMessenger {
  const push = async (message: FlexMessage) => {
    const response = await fetch("https://api.line.me/v2/bot/message/push", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ to: lineGroupId, messages: [message] }),
    });
    // LINEの応答には送った内容が入ることがあるので、番号だけを残す。
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  };

  return {
    pushWeekly: (report) => push(weeklyMessage(report, appUrl)),
    pushDaily: (report) => push(dailyMessage(report, appUrl)),
  };
}

import { randomUUID } from "node:crypto";
import { createServer } from "node:http";

/** LINEから届いた内容から、グループのIDだけを取り出す。会話の内容は使わない。 */
export function groupIdsIn(body) {
  let events;
  try {
    ({ events } = JSON.parse(body));
  } catch {
    return [];
  }
  if (!Array.isArray(events)) return [];
  return events
    .filter(
      (event) => event?.source?.type === "group" && event.type !== "leave",
    )
    .map((event) => event.source.groupId);
}

/**
 * LINEのWebhookを、手元で一時的に受け取る。
 * 推測できないパスだけに応え、グループのIDのほかは残さない。
 */
export async function startReceiver(onGroup) {
  const path = `/${randomUUID()}`;
  const server = createServer(async (request, response) => {
    if (request.method !== "POST" || request.url !== path) {
      response.writeHead(404).end();
      return;
    }
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    response.writeHead(200).end();
    for (const id of groupIdsIn(Buffer.concat(chunks).toString())) onGroup(id);
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return {
    path,
    origin: `http://127.0.0.1:${server.address().port}`,
    close() {
      server.close();
      server.closeAllConnections();
    },
  };
}

import { Hono } from "hono";
import { z } from "zod";
import { AppError } from "../../../shared/application/app-error";
import type { Clock } from "../../../shared/application/clock";
import type {
  LineCodes,
  LineLinkRepository,
} from "../application/line-link-repository";
import type { LineMessenger } from "../application/line-messenger";
import { type LineEvent, receiveLineEvent } from "../application/links";
import type { VerifyLineSignature } from "../application/verify-line-signature";

const group = z.object({ type: z.literal("group"), groupId: z.string() });

// 使わない種類のイベントと、個人のトークは、どれにも当てはまらずに捨てられる。
const eventSchema = z.union([
  z
    .object({
      type: z.literal("message"),
      replyToken: z.string(),
      source: group,
      message: z.object({ type: z.literal("text"), text: z.string() }),
    })
    .transform(
      ({ source, replyToken, message }): LineEvent => ({
        type: "text",
        lineGroupId: source.groupId,
        replyToken,
        text: message.text,
      }),
    ),
  z.object({ type: z.literal("leave"), source: group }).transform(
    ({ source }): LineEvent => ({
      type: "leave",
      lineGroupId: source.groupId,
    }),
  ),
]);

const bodySchema = z.object({ events: z.array(z.unknown()) });

/**
 * LINEからの受け口。LINEはログインできないので、app.tsでログインの確認より先に置く。
 * 代わりに、ここで署名を確かめる。
 */
export function lineWebhookRoutes(deps: {
  verifyLineSignature: VerifyLineSignature;
  lineLinks: LineLinkRepository;
  lineCodes: LineCodes;
  lineMessenger?: LineMessenger;
  clock: Clock;
}) {
  return new Hono().post("/", async (c) => {
    const body = await c.req.arrayBuffer();
    const signature = c.req.header("x-line-signature") ?? "";
    if (!(await deps.verifyLineSignature(body, signature))) {
      throw new AppError("unauthenticated");
    }
    const { events } = bodySchema.parse(
      JSON.parse(new TextDecoder().decode(body)),
    );
    for (const each of events) {
      const event = eventSchema.safeParse(each);
      if (event.success) await receiveLineEvent(deps, event.data);
    }
    return c.body(null, 200);
  });
}

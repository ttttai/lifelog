import { sendLineReportRequestSchema } from "@lifelog/contract";
import { Hono } from "hono";
import { z } from "zod";
import type { Clock } from "../../../shared/application/clock";
import type { GroupEnv } from "../../../shared/presentation/require-group-access";
import { validateJson } from "../../../shared/presentation/validate-json";
import type {
  LineCodes,
  LineLinkRepository,
} from "../application/line-link-repository";
import type { LineMessenger } from "../application/line-messenger";
import { getLineStatus, issueLineCode } from "../application/links";
import type { ReportSource } from "../application/report-source";
import { sendReportNow } from "../application/send-reports";

// /api/groups の下。認証と所属の確認は、app.tsがパスにまとめてかける。
export function lineRoutes(deps: {
  lineLinks: LineLinkRepository;
  lineCodes: LineCodes;
  lineMessenger?: LineMessenger;
  reportSource: ReportSource;
  clock: Clock;
}) {
  return (
    new Hono<GroupEnv>()
      .get("/:groupId/line", async (c) =>
        c.json(await getLineStatus(deps, c.var.access)),
      )
      // 本文は使わないが、ほかのサイトのフォームから送れないようにJSONを求める。
      .post("/:groupId/line/code", validateJson(z.object({})), async (c) => {
        // カードの「開く」は、今開いているのと同じURLにする。
        const appUrl = new URL(c.req.url).origin;
        return c.json(await issueLineCode(deps, c.var.access, appUrl), 201);
      })
      .post(
        "/:groupId/line/reports",
        validateJson(sendLineReportRequestSchema),
        async (c) => {
          const { kind } = c.req.valid("json");
          return c.json({
            sent: await sendReportNow(deps, c.var.access, kind),
          });
        },
      )
      .delete("/:groupId/line", async (c) => {
        await deps.lineLinks.delete(c.var.access);
        return c.body(null, 204);
      })
  );
}

import { z } from "zod";

export const lineStatusResponseSchema = z.object({
  // unavailableは、サーバーにLINEの設定がない。
  status: z.enum(["unavailable", "disconnected", "connected"]),
});

export type LineStatusResponse = z.infer<typeof lineStatusResponseSchema>;

export const lineCodeResponseSchema = z.object({
  // LINEのグループに送る合言葉。返すのは発行したこのときだけ。
  code: z.string(),
  expiresAt: z.string(),
});

export type LineCodeResponse = z.infer<typeof lineCodeResponseSchema>;

export const sendLineReportRequestSchema = z.object({
  kind: z.enum(["weekly", "daily"]),
});

export type LineReportKind = z.infer<
  typeof sendLineReportRequestSchema
>["kind"];

export const sendLineReportResponseSchema = z.object({
  // 毎朝のカードに載せるものがなければfalse。
  sent: z.boolean(),
});

export type SendLineReportResponse = z.infer<
  typeof sendLineReportResponseSchema
>;

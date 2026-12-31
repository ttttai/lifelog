import { z } from "zod";

export const apiErrorCodes = [
  "validation_failed",
  "unauthenticated",
  "not_found",
  "already_in_group",
  "group_full",
  "version_conflict",
  "id_taken",
  "invitation_not_found",
  "invitation_used",
  "invitation_expired",
  "invitation_revoked",
  "line_failed",
  "internal_error",
] as const;

export type ApiErrorCode = (typeof apiErrorCodes)[number];

const fieldErrorSchema = z.object({ path: z.string(), message: z.string() });

export type FieldError = z.infer<typeof fieldErrorSchema>;

export const apiErrorResponseSchema = z.object({
  error: z.object({
    // 画面が古くても応答を読めるように、知らないcodeも受け付ける。
    code: z.string(),
    fields: z.array(fieldErrorSchema).optional(),
  }),
});

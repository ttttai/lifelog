import { z } from "zod";
import { displayNameSchema } from "./groups";

export const createInvitationResponseSchema = z.object({
  // 返すのは発行したこのときだけ。
  token: z.string(),
  expiresAt: z.string(),
});

export type CreateInvitationResponse = z.infer<
  typeof createInvitationResponseSchema
>;

// tokenはURLに入れず、本文で送る。
export const previewInvitationRequestSchema = z.object({ token: z.string() });

export const previewInvitationResponseSchema = z.object({
  groupId: z.string(),
  groupName: z.string(),
  inviterName: z.string(),
});

export type PreviewInvitationResponse = z.infer<
  typeof previewInvitationResponseSchema
>;

export const acceptInvitationRequestSchema = z.object({
  token: z.string(),
  displayName: displayNameSchema,
});

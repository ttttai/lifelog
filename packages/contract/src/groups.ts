import {
  DISPLAY_NAME_MAX_LENGTH,
  GROUP_NAME_MAX_LENGTH,
  MEMBER_COLORS,
  type ParsedName,
  parseDisplayName,
  parseGroupName,
} from "@lifelog/domain";
import { z } from "zod";

// 前後の空白を除いた名前にする。APIと画面が同じ規則と文言を使う。
const nameSchema = (
  parse: (input: string) => ParsedName,
  messages: { empty: string; too_long: string },
) =>
  z.string({ error: messages.empty }).transform((input, context) => {
    const parsed = parse(input);
    if (parsed.ok) return parsed.value;
    context.addIssue({ code: "custom", message: messages[parsed.reason] });
    return z.NEVER;
  });

export const displayNameSchema = nameSchema(parseDisplayName, {
  empty: "表示名を入力してください",
  too_long: `表示名は${DISPLAY_NAME_MAX_LENGTH}文字以内で入力してください`,
});

export const groupNameSchema = nameSchema(parseGroupName, {
  empty: "グループ名を入力してください",
  too_long: `グループ名は${GROUP_NAME_MAX_LENGTH}文字以内で入力してください`,
});

export const createGroupRequestSchema = z.object({
  name: groupNameSchema,
  displayName: displayNameSchema,
});

export const renameMemberRequestSchema = z.object({
  displayName: displayNameSchema,
});

export const renameGroupRequestSchema = z.object({ name: groupNameSchema });

export const groupSchema = z.object({
  id: z.string(),
  name: z.string(),
  myMemberId: z.string(),
  // 参加した順。
  members: z.array(
    z.object({
      id: z.string(),
      displayName: z.string(),
      color: z.enum(MEMBER_COLORS),
    }),
  ),
});

export type Group = z.infer<typeof groupSchema>;

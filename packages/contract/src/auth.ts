import { z } from "zod";
import { groupSchema } from "./groups";

export const localLoginUsersResponseSchema = z.object({
  users: z.array(z.object({ email: z.string(), label: z.string() })),
});

export type LocalLoginUsersResponse = z.infer<
  typeof localLoginUsersResponseSchema
>;

export const localLoginRequestSchema = z.object({
  email: z.string({ error: "メールアドレスを指定してください" }),
});

const userSchema = z.object({ id: z.string(), email: z.string() });

export const localLoginResponseSchema = z.object({ user: userSchema });

export type LocalLoginResponse = z.infer<typeof localLoginResponseSchema>;

export const meResponseSchema = z.object({
  user: userSchema,
  group: groupSchema.nullable(),
});

export type MeResponse = z.infer<typeof meResponseSchema>;

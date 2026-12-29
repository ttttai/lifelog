import { z } from "zod";

export const localLoginUsersResponseSchema = z.object({
  users: z.array(z.object({ email: z.string(), label: z.string() })),
});

export type LocalLoginUsersResponse = z.infer<
  typeof localLoginUsersResponseSchema
>;

export const localLoginRequestSchema = z.object({
  email: z.string({ error: "メールアドレスを指定してください" }),
});

export const meResponseSchema = z.object({
  user: z.object({ id: z.string(), email: z.string() }),
});

export type MeResponse = z.infer<typeof meResponseSchema>;

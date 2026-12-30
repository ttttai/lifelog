import { FIRST_DATE, LAST_DATE } from "@lifelog/domain";
import { z } from "zod";

const yearError = "年を正しく指定してください";

export const monthlyTotalsQuerySchema = z.object({
  year: z
    .string({ error: yearError })
    .regex(/^\d{4}$/, { error: yearError })
    .transform(Number)
    .refine(
      (year) =>
        year >= Number(FIRST_DATE.slice(0, 4)) &&
        year <= Number(LAST_DATE.slice(0, 4)),
      { error: yearError },
    ),
});

const totalsSchema = z.object({ expense: z.int(), income: z.int() });

export const monthlyTotalsResponseSchema = z.object({
  // 1月から12月まで。記録のない月は0円。
  months: z.array(
    z.object({
      month: z.string(),
      all: totalsSchema,
      members: z.array(totalsSchema.extend({ memberId: z.string() })),
    }),
  ),
});

export type MonthlyTotalsResponse = z.infer<typeof monthlyTotalsResponseSchema>;

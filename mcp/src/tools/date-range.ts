import { dateRangeQuerySchema } from "@lifelog/contract";
import { z } from "zod";

export const dateField = (description: string) =>
  z.string().describe(`${description}（YYYY-MM-DD）`);

export const dateRangeInput = z.object({
  from: dateField("期間の最初の日"),
  to: dateField("期間の最後の日。最初の日から100日以内"),
});

/** 期間を確かめて、APIのクエリにする。 */
export function dateRangeQuery(range: {
  from?: string | undefined;
  to?: string | undefined;
}): string {
  return new URLSearchParams(dateRangeQuerySchema.parse(range)).toString();
}

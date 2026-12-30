import type { z } from "zod";

/** 項目の名前。種類によって項目が違うときは、どれかにあるものすべて。 */
export type FieldOf<Draft> = Draft extends unknown ? keyof Draft : never;

/** 項目ごとの、正しくない理由。 */
export type DraftErrors<Draft> = Partial<Record<FieldOf<Draft>, string>>;

export type ParsedDraft<Draft> =
  { draft: Draft; errors?: undefined } | { errors: DraftErrors<Draft> };

/** 入力をAPIと同じ規則で確かめる。理由は、項目ごとに最初の1つだけにする。 */
export function parseDraft<Draft extends object>(
  schema: z.ZodType<Draft>,
  input: Record<FieldOf<Draft>, unknown>,
): ParsedDraft<Draft> {
  const parsed = schema.safeParse(input);
  if (parsed.success) return { draft: parsed.data };
  const errors: DraftErrors<Draft> = {};
  for (const { path, message } of parsed.error.issues) {
    errors[path[0] as FieldOf<Draft>] ??= message;
  }
  return { errors };
}

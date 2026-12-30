import { z } from "zod";

type DraftResult<Draft, Problem> =
  | { ok: true; value: Draft }
  | { ok: false; errors: { path: keyof Draft; reason: Problem }[] };

/** 画面と同じ規則で確かめ、整えた値にする。 */
export function checkDraft<Draft extends object, Problem>(
  rule: (draft: Draft) => DraftResult<Draft, Problem>,
  messageOf: (path: keyof Draft, reason: Problem) => string,
) {
  return <T extends Draft>(input: T, context: z.RefinementCtx) => {
    const result = rule(input);
    if (result.ok) return { ...input, ...result.value };
    for (const { path, reason } of result.errors) {
      context.addIssue({
        code: "custom",
        path: [path],
        message: messageOf(path, reason),
      });
    }
    return z.NEVER;
  };
}

import { z } from "zod";

type DraftResult<Draft, Path, Problem> =
  | { ok: true; value: Draft }
  | { ok: false; errors: { path: Path; reason: Problem }[] };

/** 画面と同じ規則で確かめ、整えた値にする。 */
export function checkDraft<Draft extends object, Path extends string, Problem>(
  rule: (draft: Draft) => DraftResult<Draft, Path, Problem>,
  messageOf: (path: Path, reason: Problem) => string,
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

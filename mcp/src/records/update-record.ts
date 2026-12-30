import type { z } from "zod";
import type { Api } from "../lifelog/api";
import { ApiError, type FieldError } from "../lifelog/errors";

/** undefinedの項目は今のままにし、nullは消す。 */
export function mergeDraft<Draft extends object>(
  current: Draft,
  changes: { [Key in keyof Draft]?: Draft[Key] | undefined },
): Draft {
  const given = Object.entries(changes).filter(
    ([, value]) => value !== undefined,
  );
  return { ...current, ...Object.fromEntries(given) };
}

/** 今の記録を読み、指定された項目だけを変えて保存する。 */
export async function updateRecord<Saved extends object>({
  api,
  path,
  changes,
  saved,
  request,
  problem,
}: {
  api: Api;
  /** グループの下のパス。 */
  path: string;
  changes: object;
  saved: z.ZodType<Saved>;
  /** 送る項目だけを残し、内容を確かめる。 */
  request: z.ZodType;
  /** 今の記録に、その変更ができない理由。 */
  problem?: (current: Saved) => FieldError | undefined;
}): Promise<Saved> {
  const url = await api.groupPath(path);
  const current = await api.get(url, saved);
  const error = problem?.(current);
  if (error) throw new ApiError("validation_failed", [error]);
  const draft = mergeDraft(current, changes);
  return api.send("PUT", url, request.parse(draft), saved);
}

import type { z } from "zod";
import type { Api } from "../lifelog/api";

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
}: {
  api: Api;
  /** グループの下のパス。 */
  path: string;
  changes: { [Key in keyof Saved]?: Saved[Key] | undefined };
  saved: z.ZodType<Saved>;
  /** 送る項目だけを残し、内容を確かめる。 */
  request: z.ZodType;
}): Promise<Saved> {
  const url = await api.groupPath(path);
  const draft = mergeDraft(await api.get(url, saved), changes);
  return api.send("PUT", url, request.parse(draft), saved);
}

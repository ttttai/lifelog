import { z } from "zod";
import type { Api } from "../lifelog/api";
import { ApiError, type FieldError } from "../lifelog/errors";
import { needsConfirmation } from "./confirmation";
import { type RecordKind, recordId } from "./record-id";
import { runEach } from "./run-each";

type NewItem = { sourceId?: string | undefined };

/** すべての入力を確かめてから、1件ずつ保存する。 */
export async function addRecords<Item extends NewItem>({
  api,
  kind,
  path,
  items,
  toRequest,
  schema,
  confirmed,
  exists = (id) => canRead(api, `${path}/${id}`),
}: {
  api: Api;
  kind: RecordKind;
  /** グループの下のパス。 */
  path: string;
  items: Item[];
  /** 省かれた項目を埋める。 */
  toRequest: (item: Item) => object;
  schema: z.ZodType<{ id: string }>;
  confirmed: boolean;
  exists?: (id: string) => Promise<boolean>;
}) {
  const groupId = await api.groupId();
  const errors: ({ index: number } & FieldError)[] = [];
  const requests: { id: string; sourceId: string | undefined }[] = [];
  const sourceIds = new Set<string>();

  for (const [index, item] of items.entries()) {
    const { sourceId } = item;
    if (sourceId !== undefined && sourceIds.has(sourceId)) {
      const message = "同じsourceIdの記録が2つあります";
      errors.push({ index, path: "sourceId", message });
    }
    if (sourceId !== undefined) sourceIds.add(sourceId);

    const id = recordId(groupId, kind, sourceId);
    const parsed = schema.safeParse({ ...toRequest(item), id });
    if (parsed.success) {
      requests.push({ ...parsed.data, sourceId });
      continue;
    }
    for (const { path, message } of parsed.error.issues) {
      errors.push({ index, path: path.join("."), message });
    }
  }
  if (errors.length > 0) return { status: "invalid" as const, errors };
  if (items.length > 1 && !confirmed) {
    return needsConfirmation(requests.map(({ id, ...record }) => record));
  }

  const results = await runEach(requests, async ({ sourceId, ...request }) => {
    // APIは、追加した後に変わっていない記録に同じ番号で送ると、内容を置き換える。
    if (sourceId !== undefined && (await exists(request.id))) {
      return "already_exists";
    }
    await api.send("POST", await api.groupPath(path), request, z.unknown());
    return "saved";
  });
  return { status: "done" as const, results };
}

async function canRead(api: Api, path: string): Promise<boolean> {
  try {
    await api.get(await api.groupPath(path), z.unknown());
    return true;
  } catch (error) {
    if (error instanceof ApiError && error.code === "not_found") return false;
    throw error;
  }
}

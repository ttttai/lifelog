import type { z } from "zod";

export class ApiError extends Error {
  override name = "ApiError";
}

export async function fetchJson<T>(
  path: string,
  schema: z.ZodType<T>,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path);
  } catch (cause) {
    throw new ApiError(`通信に失敗しました: ${path}`, { cause });
  }
  if (!response.ok) {
    throw new ApiError(`APIがエラーを返しました: ${response.status} ${path}`);
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch (cause) {
    throw new ApiError(`応答がJSONではありません: ${path}`, { cause });
  }
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new ApiError(`応答の形が違います: ${path}`, { cause: result.error });
  }
  return result.data;
}

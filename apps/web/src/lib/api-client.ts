import { apiErrorResponseSchema, type FieldError } from "@lifelog/contract";
import type { z } from "zod";

const TIMEOUT_MS = 10_000;

export class ApiError extends Error {
  override name = "ApiError";
  readonly status?: number;
  readonly code?: string;
  readonly fields: FieldError[];

  constructor(
    message: string,
    {
      status,
      code,
      fields = [],
      cause,
    }: {
      status?: number;
      code?: string;
      fields?: FieldError[];
      cause?: unknown;
    } = {},
  ) {
    super(message, { cause });
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export async function requestJson<T>(
  path: string,
  {
    schema,
    method = "GET",
    body,
  }: {
    schema: z.ZodType<T>;
    method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
    body?: unknown;
  },
): Promise<T> {
  let response: Response;
  let text: string | undefined;
  try {
    response = await fetch(path, {
      method,
      headers: {
        // Cloudflare Accessの期限が切れたときに、ログイン画面への転送ではなく401を受け取る。
        "X-Requested-With": "XMLHttpRequest",
        ...(body !== undefined && { "Content-Type": "application/json" }),
      },
      redirect: "manual",
      ...(body !== undefined && { body: JSON.stringify(body) }),
      // 本文を読み終わるまでを打ち切りの対象にする。
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    text = response.status === 204 ? undefined : await response.text();
  } catch (cause) {
    throw new ApiError(`通信に失敗しました: ${path}`, { cause });
  }

  // APIは転送を返さないので、転送されたらログインが切れている。
  if (response.type === "opaqueredirect") {
    throw new ApiError(`ログインが切れています: ${path}`, { status: 401 });
  }

  const { status } = response;
  let json: unknown;
  let parseError: unknown;
  try {
    json = text === undefined ? undefined : JSON.parse(text);
  } catch (cause) {
    parseError = cause;
  }

  if (!response.ok) {
    const error = apiErrorResponseSchema.safeParse(json).data?.error;
    throw new ApiError(`APIがエラーを返しました: ${status} ${path}`, {
      status,
      code: error?.code,
      fields: error?.fields,
    });
  }
  if (parseError) {
    throw new ApiError(`応答がJSONではありません: ${path}`, {
      status,
      cause: parseError,
    });
  }
  const result = schema.safeParse(json);
  if (!result.success) {
    throw new ApiError(`応答の形が違います: ${path}`, {
      status,
      cause: result.error,
    });
  }
  return result.data;
}

// サーバーが理由を返した項目。なければundefined。
export const rejectedField = (error: unknown, path: string) =>
  error instanceof ApiError
    ? error.fields.find((item) => item.path === path)
    : undefined;

export const isNotFound = (error: unknown) =>
  error instanceof ApiError && error.code === "not_found";

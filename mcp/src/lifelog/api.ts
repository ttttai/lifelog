import {
  apiErrorResponseSchema,
  type MeResponse,
  meResponseSchema,
} from "@lifelog/contract";
import type { z } from "zod";
import type { Login } from "./access-login";
import { ApiError, LoginRefused, Unreachable } from "./errors";

const TIMEOUT_MS = 30_000;

export type Api = {
  /** pathは /api から始める。 */
  get<T>(path: string, schema: z.ZodType<T>): Promise<T>;
  send<T>(
    method: "POST" | "PUT",
    path: string,
    body: unknown,
    schema: z.ZodType<T>,
  ): Promise<T>;
  delete(path: string): Promise<void>;
  me(): Promise<MeResponse>;
  groupId(): Promise<string>;
  /** グループの下のパスにする。 */
  groupPath(path: string): Promise<string>;
};

export function createApi(
  url: URL,
  login: Login,
  fetch: typeof globalThis.fetch,
): Api {
  async function request(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<Response> {
    const headers = await login.headers();
    const response = await fetch(new URL(path, url), {
      method,
      headers:
        body === undefined
          ? headers
          : { ...headers, "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      // 証明を付けたまま、別のURLへ送らない。
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }).catch(() => {
      throw new Unreachable();
    });
    const { status } = response;
    // Accessは、証明を受け付けないとログイン画面に転送する。
    if ((status >= 300 && status < 400) || status === 401 || status === 403) {
      throw new LoginRefused();
    }
    if (!response.ok) throw await readError(response);
    return response;
  }

  async function read<T>(response: Response, schema: z.ZodType<T>): Promise<T> {
    const parsed = schema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) throw new ApiError("internal_error");
    return parsed.data;
  }

  let knownGroupId: string | undefined;

  const api: Api = {
    get: async (path, schema) => read(await request("GET", path), schema),
    send: async (method, path, body, schema) =>
      read(await request(method, path, body), schema),
    delete: async (path) => {
      await request("DELETE", path);
    },
    me: () => api.get("/api/me", meResponseSchema),
    async groupId() {
      if (knownGroupId === undefined) {
        const { group } = await api.me();
        if (!group) throw new ApiError("no_group");
        knownGroupId = group.id;
      }
      return knownGroupId;
    },
    groupPath: async (path) => `/api/groups/${await api.groupId()}/${path}`,
  };
  return api;
}

async function readError(response: Response): Promise<ApiError> {
  const parsed = apiErrorResponseSchema.safeParse(
    await response.json().catch(() => null),
  );
  if (!parsed.success) return new ApiError("internal_error");
  const { code, fields } = parsed.data.error;
  return new ApiError(code, fields);
}

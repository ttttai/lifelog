import type { Category, Group } from "@lifelog/contract";
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { onTestFinished } from "vitest";
import { createApi } from "../src/lifelog/api";
import { createServer } from "../src/server";

export const GROUP_ID = "11111111-1111-4111-8111-111111111111";
export const ME = "member-me";
export const PARTNER = "member-partner";

const group: Group = {
  id: GROUP_ID,
  name: "テストの家",
  myMemberId: ME,
  members: [
    { id: ME, displayName: "わたし", color: "blue" },
    { id: PARTNER, displayName: "あいて", color: "rose" },
  ],
};

export const categories: Category[] = [
  { id: "cat-event", kind: "event", name: "仕事", color: "red", hidden: false },
  {
    id: "cat-food",
    kind: "expense",
    name: "食費",
    color: "orange",
    hidden: false,
  },
  {
    id: "cat-salary",
    kind: "income",
    name: "給与",
    color: "amber",
    hidden: true,
  },
];

export type Sent = { method: string; path: string; body: unknown };
type Reply = Response | object;
type Handler = Reply | ((sent: Sent) => Reply);

export const apiError = (
  status: number,
  code: string,
  fields?: { path: string; message: string }[],
) => Response.json({ error: { code, fields } }, { status });

/**
 * 偽のLifeLog。キーは「GET events/1」のように、グループの下のパスで書く。
 * 決めていないものは404にする。
 */
export function fakeLifelog(handlers: Record<string, Handler> = {}) {
  const sent: Sent[] = [];
  const all: Record<string, Handler> = {
    "GET /api/me": { user: { id: "user-me", email: "me@example.com" }, group },
    ...Object.fromEntries(
      (["event", "expense", "income"] as const).map((kind) => [
        `GET categories?kind=${kind}`,
        { categories: categories.filter((c) => c.kind === kind) },
      ]),
    ),
    ...handlers,
  };
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    const prefix = `/api/groups/${GROUP_ID}/`;
    const path = `${url.pathname}${url.search}`;
    const request: Sent = {
      method: init?.method ?? "GET",
      path: path.startsWith(prefix) ? path.slice(prefix.length) : path,
      body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
    };
    sent.push(request);
    const handler = all[`${request.method} ${request.path}`];
    if (!handler) return apiError(404, "not_found");
    const reply = typeof handler === "function" ? handler(request) : handler;
    return reply instanceof Response ? reply.clone() : Response.json(reply);
  };
  return {
    fetch,
    sent,
    /** 記録を変えようとしたもの。 */
    writes: () => sent.filter(({ method }) => method !== "GET"),
  };
}

type Result = { isError: boolean; text: string; data: unknown };

/** 公式のクライアントから、道具を呼ぶ。 */
export async function connect(
  fake: { fetch: typeof globalThis.fetch },
  login: { headers(): Promise<Record<string, string>> } = {
    headers: async () => ({}),
  },
) {
  const api = createApi(new URL("https://lifelog.test"), login, fake.fetch);
  const handler = createMcpHandler(() => createServer(api));
  const client = new Client(
    { name: "test", version: "0.0.0" },
    { versionNegotiation: { mode: "auto" } },
  );
  await client.connect(
    new StreamableHTTPClientTransport(new URL("http://mcp.test/mcp"), {
      fetch: (url, init) => handler.fetch(new Request(url, init)),
    }),
  );
  onTestFinished(async () => {
    await client.close();
    await handler.close();
  });
  return {
    client,
    async call(name: string, args: object = {}): Promise<Result> {
      const result = await client.callTool({ name, arguments: { ...args } });
      const [content] = result.content;
      const text = content?.type === "text" ? content.text : "";
      let data: unknown;
      try {
        data = JSON.parse(text);
      } catch {
        // エラーの文は、JSONではない。
      }
      return { isError: result.isError === true, text, data };
    },
  };
}

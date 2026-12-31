import type {
  AccountBookEntry,
  AssetsResponse,
  Category,
  Event,
  FixedCost,
  Group,
  Todo,
  Transaction,
} from "@lifelog/contract";
import { vi } from "vitest";

type Handler = (body: unknown, url: URL) => Response | Promise<Response>;

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

export const apiError = (code: string, status: number) =>
  json({ error: { code } }, status);

export const offline: Handler = () => {
  throw new TypeError("Failed to fetch");
};

// キーは「GET /api/me」の形。?から後は含めない。
export function stubApi(routes: Record<string, Handler>) {
  const fetch = vi.fn(async (path: string, init: RequestInit) => {
    const url = new URL(path, "http://localhost");
    const key = `${init.method} ${url.pathname}`;
    const handler = routes[key];
    if (!handler) {
      throw new Error(`想定外のリクエストです: ${key}`);
    }
    return handler(
      init.body ? JSON.parse(init.body as string) : undefined,
      url,
    );
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

// 仮ログインのAPIを、ログインしている人を覚える形で真似る。
export function stubSession(email?: string, group: Group | null = null) {
  const session = { email, group };
  const user = () => ({ id: `id-${session.email}`, email: session.email });
  const me = () => json({ user: user(), group: session.group });
  const routes: Record<string, Handler> = {
    "GET /api/me": () =>
      session.email ? me() : apiError("unauthenticated", 401),
    "GET /api/groups/g1/account-book": () => json({ entries: [] }),
    "GET /api/groups/g1/assets": () => json({ accounts: [], records: [] }),
    "GET /api/groups/g1/budgets": () => json({ budgets: [] }),
    "GET /api/groups/g1/categories/frequent": () => json({ categories: [] }),
    "GET /api/groups/g1/events": () => json({ events: [] }),
    "GET /api/groups/g1/todos/open": () => json({ todos: [] }),
    "GET /api/groups/g1/todos/due": () => json({ todos: [] }),
    "GET /api/local-login/users": () =>
      json({
        users: [
          { email: "user1@example.com", label: "開発用1" },
          { email: "user2@example.com", label: "開発用2" },
        ],
      }),
    "POST /api/local-login": (body) => {
      session.email = (body as { email: string }).email;
      return json({ user: user() });
    },
    "DELETE /api/local-login": () => {
      session.email = undefined;
      return new Response(null, { status: 204 });
    },
  };
  return { session, routes, fetch: stubApi(routes) };
}

export const sampleGroup: Group = {
  id: "g1",
  name: "ふたりの家",
  myMemberId: "m1",
  members: [
    { id: "m1", displayName: "たろう", color: "blue" },
    { id: "m2", displayName: "はなこ", color: "rose" },
  ],
};

export const sampleEvent = (event: Partial<Event> = {}): Event => {
  const startDate = event.startDate ?? "2027-01-12";
  return {
    id: event.title ?? "e1",
    title: "予定",
    memberId: null,
    categoryId: null,
    category: null,
    startDate,
    endDate: startDate,
    startTime: null,
    endTime: null,
    location: null,
    note: null,
    recurrence: "none",
    recurrenceUntil: null,
    version: 1,
    ...event,
  };
};

export const sampleTodo = (todo: Partial<Todo> = {}): Todo => ({
  id: todo.title ?? "t1",
  title: "Todo",
  dueDate: null,
  memberId: null,
  eventId: null,
  eventTitle: null,
  note: null,
  completedAt: null,
  version: 1,
  ...todo,
});

export const sampleCategory = (category: Partial<Category> = {}): Category => ({
  id: category.name ?? "c1",
  kind: "event",
  name: "カテゴリ",
  color: "green",
  hidden: false,
  ...category,
});

const sampleRecord = {
  amount: 1000,
  date: "2027-01-12",
  categoryId: "c1",
  category: { name: "カテゴリ", color: "green" },
  note: null,
  version: 1,
} as const;

/** 自分だけが負担する支出。 */
export const sampleExpense = (
  expense: Partial<Extract<Transaction, { kind: "expense" }>> = {},
): Transaction => ({
  ...sampleRecord,
  id: "x1",
  kind: "expense",
  split: { method: "single", memberId: "m1" },
  shares: [{ memberId: "m1", amount: expense.amount ?? sampleRecord.amount }],
  ...expense,
});

export const sampleIncome = (
  income: Partial<Extract<Transaction, { kind: "income" }>> = {},
): Transaction => ({
  ...sampleRecord,
  id: "i1",
  kind: "income",
  memberId: "m1",
  shares: [],
  ...income,
});

/** 自分だけが負担する支出の明細。 */
export const sampleEntry = (
  entry: Partial<AccountBookEntry> = {},
): AccountBookEntry => ({
  source: { type: "transaction", id: entry.note ?? "x1" },
  kind: "expense",
  date: "2027-01-12",
  amount: 1000,
  memberId: null,
  category: { id: "c1", name: "カテゴリ", color: "green" },
  splitMethod: "single",
  shares: [{ memberId: "m1", amount: entry.amount ?? 1000 }],
  note: null,
  ...entry,
});

type Revision = FixedCost["revisions"][number];

/** 自分だけが負担する固定費の、ある月からの内容。 */
export const sampleRevision = (revision: Partial<Revision> = {}): Revision => ({
  effectiveMonth: "2026-10",
  amount: 1000,
  category: { id: "c1", name: "カテゴリ", color: "green" },
  split: { method: "single", memberId: "m1" },
  shares: [{ memberId: "m1", amount: revision.amount ?? 1000 }],
  dayOfMonth: 27,
  ...revision,
});

export const sampleFixedCost = (cost: Partial<FixedCost> = {}): FixedCost => ({
  id: cost.name ?? "f1",
  name: "固定費",
  endMonth: null,
  version: 1,
  revisions: [sampleRevision()],
  ...cost,
});

/** 10月の記録はない。二人の口座と、金額が0円の現金を含む。 */
export const sampleAssets: AssetsResponse = {
  accounts: [
    { id: "a", name: "A銀行", kind: "bank", memberId: "m1" },
    { id: "shared", name: "共同口座", kind: "bank", memberId: null },
    { id: "b", name: "B証券", kind: "securities", memberId: "m2" },
    { id: "cash", name: "財布", kind: "cash", memberId: "m1" },
  ],
  records: [
    { month: "2026-09", balances: [{ accountId: "a", amount: 500 }] },
    {
      month: "2026-11",
      balances: [
        { accountId: "a", amount: 450 },
        { accountId: "shared", amount: 150 },
        { accountId: "b", amount: 300 },
        { accountId: "cash", amount: 0 },
      ],
    },
    {
      month: "2026-12",
      balances: [
        { accountId: "a", amount: 500 },
        { accountId: "shared", amount: 100 },
        { accountId: "b", amount: 400 },
        { accountId: "cash", amount: 0 },
      ],
    },
  ],
};

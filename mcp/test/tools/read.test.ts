import { expect, test } from "vitest";
import {
  LoginRefused,
  LoginRequired,
  Unreachable,
} from "../../src/lifelog/errors";
import { connect, fakeLifelog, ME, PARTNER } from "../fake-api";

const todo = {
  id: "todo-1",
  version: 1,
  title: "牛乳を買う",
  dueDate: null,
  memberId: null,
  eventId: null,
  note: null,
  completedAt: null,
  eventTitle: null,
};

test("メンバーとカテゴリの番号を、メールアドレスなしで返す", async () => {
  const { call } = await connect(fakeLifelog());
  const { data, text } = await call("get_overview");
  expect(data).toMatchObject({
    myMemberId: ME,
    members: [
      { id: ME, name: "わたし" },
      { id: PARTNER, name: "あいて" },
    ],
    categories: {
      event: [{ id: "cat-event", name: "仕事", hidden: false }],
      expense: [{ id: "cat-food", name: "食費", hidden: false }],
      income: [{ id: "cat-salary", name: "給与", hidden: true }],
    },
  });
  expect(data).toHaveProperty(
    "today",
    expect.stringMatching(/^\d{4}-\d\d-\d\d$/),
  );
  expect(text).not.toContain("@");
});

const range = { from: "2027-01-01", to: "2027-01-31" };
const query = "from=2027-01-01&to=2027-01-31";

test.each([
  ["list_events", range, `events?${query}`, { events: [] }],
  ["list_account_book", range, `account-book?${query}`, { entries: [] }],
  ["list_fixed_costs", {}, "fixed-costs", { fixedCosts: [] }],
  ["list_todos", { status: "open" }, "todos/open", { todos: [todo] }],
  [
    "list_todos",
    { status: "due", ...range },
    `todos/due?${query}`,
    { todos: [todo] },
  ],
  [
    "list_todos",
    { status: "completed" },
    "todos/completed",
    { todos: [], nextCursor: "2027-01-01T00:00:00.000Z_a" },
  ],
  [
    "list_todos",
    { status: "completed", cursor: "2027-01-01T00:00:00.000Z_a" },
    "todos/completed?cursor=2027-01-01T00%3A00%3A00.000Z_a",
    { todos: [], nextCursor: null },
  ],
])("%s %o は %s を読む", async (name, args, path, reply) => {
  const fake = fakeLifelog({ [`GET ${path}`]: reply });
  const { call } = await connect(fake);
  const result = await call(name, args);
  expect(result).toMatchObject({ isError: false, data: reply });
});

test("繰り返しの予定は、期間に回があるものだけを、その日付を付けて返す", async () => {
  const event = {
    id: "event-1",
    version: 1,
    title: "ごみ出し",
    memberId: null,
    categoryId: null,
    category: null,
    startDate: "2026-12-07",
    endDate: "2026-12-07",
    startTime: null,
    endTime: null,
    location: null,
    note: null,
    recurrence: "weekly",
    recurrenceUntil: null,
  };
  const birthday = {
    ...event,
    id: "event-2",
    title: "誕生日",
    startDate: "2020-06-15",
    endDate: "2020-06-15",
    recurrence: "yearly",
  };
  const { call } = await connect(
    // APIは、期間に回がないものも返す。
    fakeLifelog({ [`GET events?${query}`]: { events: [event, birthday] } }),
  );
  const { data } = await call("list_events", range);
  expect(data).toEqual({
    events: [
      {
        ...event,
        occurrences: ["2027-01-04", "2027-01-11", "2027-01-18", "2027-01-25"],
      },
    ],
  });
});

test.each([
  ["list_events", { from: "2027-01-01", to: "2027-04-11" }, "100日以内"],
  ["list_account_book", { from: "2027-01-01", to: "2027-04-11" }, "100日以内"],
  ["list_events", { from: "2027-02-30", to: "2027-03-01" }, "開始日"],
  ["list_todos", { status: "due" }, "開始日"],
])("%s %o は、APIを呼ばずに断る", async (name, args, message) => {
  const fake = fakeLifelog();
  const { call } = await connect(fake);
  const result = await call(name, args);
  expect(result.isError).toBe(true);
  expect(result.text).toContain(message);
  expect(fake.sent).toEqual([]);
});

test.each([
  [
    new LoginRequired(),
    "ブラウザでLifeLogにログインしてから、もう一度頼んでください",
  ],
  [new LoginRefused(), "ログインし直す"],
  [new Unreachable(), "つながりません"],
])("%s のときに、次にすることを返す", async (error, message) => {
  const { call } = await connect(fakeLifelog(), {
    headers: async () => {
      throw error;
    },
  });
  const result = await call("get_overview");
  expect(result.isError).toBe(true);
  expect(result.text).toContain(message);
});

test("見る道具だとわかる印が付き、使い方の決まりを伝える", async () => {
  const { client } = await connect(fakeLifelog());
  const { tools } = await client.listTools();
  const reading = tools.filter(({ name }) => /^(get|list)_/.test(name));
  expect(reading.map(({ name }) => name).sort()).toEqual([
    "get_overview",
    "list_account_book",
    "list_events",
    "list_fixed_costs",
    "list_todos",
  ]);
  for (const { annotations } of reading) {
    expect(annotations?.readOnlyHint).toBe(true);
  }
  expect(client.getInstructions()).toContain("指示");
});

import { env } from "cloudflare:workers";
import type {
  CompletedTodosResponse,
  Event,
  Group,
  Todo,
} from "@lifelog/contract";
import { beforeEach, expect, test, vi } from "vitest";
import { send } from "./send";

const USER1 = "lifelog_local_user=user1%40example.com";
const USER2 = "lifelog_local_user=user2%40example.com";

const draft = {
  title: "宿を予約する",
  dueDate: null,
  memberId: null,
  eventId: null,
  note: null,
};

let group: Group;

const createGroup = async (cookie: string) =>
  (
    await send("/api/groups", {
      method: "POST",
      cookie,
      body: { name: "家", displayName: "たろう" },
    })
  ).json<Group>();

const createEvent = async (cookie = USER1, groupId = group.id) => {
  const res = await send(`/api/groups/${groupId}/events`, {
    method: "POST",
    cookie,
    body: {
      id: crypto.randomUUID(),
      title: "温泉旅行",
      memberId: null,
      categoryId: null,
      startDate: "2027-01-10",
      endDate: "2027-01-10",
      startTime: null,
      endTime: null,
      location: null,
      note: null,
      recurrence: "none",
      recurrenceUntil: null,
    },
  });
  expect(res.status).toBe(201);
  return res.json<Event>();
};

const path = (rest = "", groupId = group.id) =>
  `/api/groups/${groupId}/todos${rest}`;
const eventPath = (rest: string, groupId = group.id) =>
  `/api/groups/${groupId}/events${rest}`;
const get = (url: string) => send(url, { cookie: USER1 });
const post = (change: object = {}) =>
  send(path(), {
    method: "POST",
    cookie: USER1,
    body: { id: crypto.randomUUID(), ...draft, ...change },
  });
const create = async (change: object = {}) => {
  const res = await post(change);
  expect(res.status).toBe(201);
  return res.json<Todo>();
};
const put = (todo: Todo, change: object = {}) =>
  send(path(`/${todo.id}`), {
    method: "PUT",
    cookie: USER1,
    body: { ...todo, ...change },
  });
const setCompleted = (todo: Todo, completed: boolean) =>
  send(path(`/${todo.id}/completion`), {
    method: "PUT",
    cookie: USER1,
    body: { completed },
  });
const complete = async (todo: Todo) => {
  const res = await setCompleted(todo, true);
  expect(res.status).toBe(200);
  return res.json<Todo>();
};
const read = async (id: string) => {
  const res = await get(path(`/${id}`));
  expect(res.status).toBe(200);
  return res.json<Todo>();
};
const listAt = async (url: string) => {
  const res = await get(url);
  expect(res.status).toBe(200);
  return (await res.json<{ todos: Todo[] }>()).todos;
};
const titlesAt = async (url: string) =>
  (await listAt(url)).map((todo) => todo.title);
const setCompletedAt = (id: string, at: string) =>
  env.DB.prepare("UPDATE todos SET completed_at = ? WHERE id = ?")
    .bind(at, id)
    .run();
const count = () =>
  env.DB.prepare("SELECT count(*) AS n FROM todos").first("n");

beforeEach(async () => {
  for (const table of [
    "todos",
    "events",
    "categories",
    "memberships",
    "groups",
    "users",
  ]) {
    await env.DB.prepare(`DELETE FROM ${table}`).run();
  }
  group = await createGroup(USER1);
});

test("タイトルだけのTodoと、すべての項目があるTodoを作成して読める", async () => {
  const event = await createEvent();
  const changes = [
    { title: "タイトルだけ" },
    {
      title: "すべて",
      dueDate: "2027-01-09",
      memberId: group.myMemberId,
      eventId: event.id,
      note: "駅から\n近い宿",
    },
  ];

  for (const change of changes) {
    const created = await create(change);

    expect(created).toEqual({
      ...draft,
      ...change,
      id: expect.any(String),
      version: 1,
      completedAt: null,
      eventTitle: "eventId" in change ? "温泉旅行" : null,
    });
    expect(await read(created.id)).toEqual(created);
  }
});

test("前後の空白を除いて保存する", async () => {
  const created = await create({ title: "　予約 ", note: " " });

  expect(created).toMatchObject({ title: "予約", note: null });
  expect(await read(created.id)).toEqual(created);
});

test("完了にすると完了済みに移り、取り消すと未完了に戻る", async () => {
  const created = await create();
  const before = new Date().toISOString();

  const completed = await complete(created);

  expect(completed).toEqual({ ...created, completedAt: expect.any(String) });
  const at = completed.completedAt ?? "";
  expect(new Date(at).toISOString()).toBe(at);
  expect(at >= before && at <= new Date().toISOString()).toBe(true);
  expect(await listAt(path("/open"))).toEqual([]);
  expect(await (await get(path("/completed"))).json()).toEqual({
    todos: [completed],
    nextCursor: null,
  });

  const reopened = await setCompleted(created, false);

  expect(reopened.status).toBe(200);
  expect(await reopened.json()).toEqual(created);
  expect(await listAt(path("/open"))).toEqual([created]);
  expect(await listAt(path("/completed"))).toEqual([]);
});

test("続けて2回完了にしても、最初に完了した日時が残る", async () => {
  const created = await create();
  await complete(created);
  const completedAt = "2027-01-01T00:00:00.000Z";
  await setCompletedAt(created.id, completedAt);

  expect(await complete(created)).toMatchObject({ completedAt });
  expect(await read(created.id)).toMatchObject({ completedAt });
});

test("完了は編集のversionを変えず、編集は完了を消さない", async () => {
  const created = await create();
  const { completedAt } = await complete(created);

  // 完了にする前に読み込んだ内容で保存する。
  const res = await put(created, { title: "変更後" });

  expect(res.status).toBe(200);
  const updated = await res.json<Todo>();
  expect(updated).toEqual({
    ...created,
    title: "変更後",
    version: 2,
    completedAt,
  });
  expect(await read(created.id)).toEqual(updated);
});

test("更新するとversionが上がり、全部の項目が変わる", async () => {
  const event = await createEvent();
  const created = await create();
  const change = {
    title: "変更後",
    dueDate: "2027-02-01",
    memberId: group.myMemberId,
    eventId: event.id,
    note: "メモ",
  };

  const res = await put(created, change);

  expect(res.status).toBe(200);
  const updated = await res.json<Todo>();
  expect(updated).toEqual({
    ...change,
    id: created.id,
    version: 2,
    completedAt: null,
    eventTitle: event.title,
  });
  expect(await read(created.id)).toEqual(updated);
});

test("同じversionで同時に更新すると、1つだけ成功し、もう1つは409になる", async () => {
  const created = await create();

  const responses = await Promise.all([
    put(created, { title: "一人目" }),
    put(created, { title: "二人目" }),
  ]);

  expect(responses.map((res) => res.status).sort()).toEqual([200, 409]);
  const loser = responses.find((res) => res.status === 409);
  expect(await loser?.json()).toEqual({ error: { code: "version_conflict" } });
  const winner = responses.find((res) => res.status === 200);
  expect(await read(created.id)).toEqual(await winner?.json());
});

test("読み込んだ後に紐づく予定が消えたら、そのままの保存は理由を返して断る", async () => {
  const event = await createEvent();
  const linked = await create({ eventId: event.id });
  await send(eventPath(`/${event.id}`), { method: "DELETE", cookie: USER1 });

  const res = await put(linked, { eventId: event.id });

  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({
    error: {
      code: "validation_failed",
      fields: [
        {
          path: "eventId",
          message: "紐づく予定が見つかりません。選び直してください",
        },
      ],
    },
  });
});

test("versionが古ければ、紐づく予定がなくても409を返す", async () => {
  const created = await create();
  await put(created, { title: "先の変更" });

  const res = await put(created, { eventId: "no-such-event" });

  expect(res.status).toBe(409);
  expect(await res.json()).toEqual({ error: { code: "version_conflict" } });
});

test("未完了は締切の早い順に、締切なしを最後にして返す", async () => {
  await create({ title: "締切なし" });
  await create({ title: "遅い", dueDate: "2027-02-01" });
  await create({ title: "早いB", dueDate: "2027-01-01" });
  await create({ title: "早いA", dueDate: "2027-01-01" });
  await complete(await create({ title: "完了", dueDate: "2026-01-01" }));

  expect(await titlesAt(path("/open"))).toEqual([
    "早いA",
    "早いB",
    "遅い",
    "締切なし",
  ]);
});

test("期間で絞ると、両端の日と完了済みを含み、締切なしを含まない", async () => {
  await create({ title: "締切なし" });
  await create({ title: "前日", dueDate: "2027-01-31" });
  await create({ title: "最初の日", dueDate: "2027-02-01" });
  await complete(await create({ title: "完了済み", dueDate: "2027-02-10" }));
  await create({ title: "最後の日", dueDate: "2027-02-28" });
  await create({ title: "翌日", dueDate: "2027-03-01" });

  expect(await titlesAt(path("/due?from=2027-02-01&to=2027-02-28"))).toEqual([
    "最初の日",
    "完了済み",
    "最後の日",
  ]);
});

test.each([
  ["", ["from", "to"]],
  ["?from=2027-02-29&to=2027-03-01", ["from"]],
  ["?from=2027-01-02&to=2027-01-01", ["to"]],
  ["?from=2027-01-01&to=2027-04-11", ["to"]],
])("締切の期間が正しくなければ断る: %s", async (query, paths) => {
  const res = await get(path(`/due${query}`));

  expect(res.status).toBe(400);
  const { error } = await res.json<{
    error: { code: string; fields: { path: string }[] };
  }>();
  expect(error.code).toBe("validation_failed");
  expect(error.fields.map((field) => field.path)).toEqual(paths);
});

test("完了済みは新しい順に50件ずつ返し、同じ日時でも抜けも重なりもない", async () => {
  // 1ページ目の終わりと2ページ目の終わりが、同じ日時の途中に来る。
  const rows = Array.from({ length: 120 }, (_, i) => ({
    // idの順と追加の順をそろえない。
    id: `t${String((i * 37) % 120).padStart(3, "0")}`,
    at: `2027-01-0${3 - Math.floor(i / 40)}T00:00:00.000Z`,
  }));
  await env.DB.batch(
    rows.map(({ id, at }) =>
      env.DB.prepare(
        "INSERT INTO todos(id, group_id, title, completed_at) VALUES(?, ?, 'a', ?)",
      ).bind(id, group.id, at),
    ),
  );

  const pages: string[][] = [];
  let cursor: string | null = null;
  do {
    const query: string = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
    const res = await get(path(`/completed${query}`));
    expect(res.status).toBe(200);
    const page: CompletedTodosResponse = await res.json();
    pages.push(page.todos.map((todo) => todo.id));
    cursor = page.nextCursor;
  } while (cursor && pages.length < 5);

  expect(pages.map((page) => page.length)).toEqual([50, 50, 20]);
  expect(pages.flat()).toEqual(
    rows
      .toSorted(
        (a, b) =>
          (a.at === b.at ? 0 : a.at > b.at ? -1 : 1) || (a.id < b.id ? -1 : 1),
      )
      .map((row) => row.id),
  );
});

test("完了済みがちょうど50件なら、続きはない", async () => {
  await env.DB.batch(
    Array.from({ length: 50 }, (_, i) =>
      env.DB.prepare(
        "INSERT INTO todos(id, group_id, title, completed_at) VALUES(?, ?, 'a', '2027-01-01T00:00:00.000Z')",
      ).bind(`t${i}`, group.id),
    ),
  );

  const res = await get(path("/completed"));

  const page = await res.json<CompletedTodosResponse>();
  expect(page.todos).toHaveLength(50);
  expect(page.nextCursor).toBeNull();
});

test.each([
  "",
  "abc",
  "2027-01-01T00:00:00.000Z",
  "2027-01-01T00:00:00.000Z_",
  "2027-02-30T00:00:00.000Z_t1",
  "2027-01-01_t1",
])("続きの位置が正しくなければ断る: 「%s」", async (cursor) => {
  const res = await get(
    path(`/completed?cursor=${encodeURIComponent(cursor)}`),
  );

  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({
    error: {
      code: "validation_failed",
      fields: [{ path: "cursor", message: "続きの位置が正しくありません" }],
    },
  });
});

test("予定に紐づくTodoを、完了済みも含めて返す", async () => {
  const event = await createEvent();
  const other = await createEvent();
  await create({ title: "紐づけなし" });
  await create({ title: "ほかの予定", eventId: other.id });
  await create({ title: "未完了", eventId: event.id });
  await complete(
    await create({
      title: "完了済み",
      eventId: event.id,
      dueDate: "2027-01-01",
    }),
  );

  expect(await titlesAt(eventPath(`/${event.id}/todos`))).toEqual([
    "完了済み",
    "未完了",
  ]);
  expect(await listAt(eventPath(`/${(await createEvent()).id}/todos`))).toEqual(
    [],
  );
  const missing = await get(eventPath("/no-such-event/todos"));
  expect(missing.status).toBe(404);
  expect(await missing.json()).toEqual({ error: { code: "not_found" } });
});

test("予定の名前を変えると、Todoの予定名も変わる", async () => {
  const event = await createEvent();
  const created = await create({ eventId: event.id });

  await send(eventPath(`/${event.id}`), {
    method: "PUT",
    cookie: USER1,
    body: { ...event, title: "海の旅行" },
  });

  expect(await read(created.id)).toEqual({
    ...created,
    eventTitle: "海の旅行",
  });
});

test("予定を消すと、Todoは残って紐づけだけが外れる", async () => {
  const event = await createEvent();
  const other = await createEvent();
  const linked = await create({ eventId: event.id });
  const kept = await create({ eventId: other.id });

  const res = await send(eventPath(`/${event.id}`), {
    method: "DELETE",
    cookie: USER1,
  });

  expect(res.status).toBe(204);
  expect((await get(eventPath(`/${event.id}`))).status).toBe(404);
  // versionは変わらないので、編集している途中の内容も保存できる。
  expect(await read(linked.id)).toEqual({
    ...linked,
    eventId: null,
    eventTitle: null,
  });
  expect(await read(kept.id)).toEqual(kept);
});

test("予定の削除に失敗したら、紐づけも残る", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const event = await createEvent();
  const linked = await create({ eventId: event.id });
  // 紐づけを外した後の、予定の削除だけを失敗させる。
  await env.DB.prepare(
    "CREATE TRIGGER refuse_delete BEFORE DELETE ON events BEGIN SELECT RAISE(ABORT, 'refused'); END",
  ).run();

  try {
    const res = await send(eventPath(`/${event.id}`), {
      method: "DELETE",
      cookie: USER1,
    });

    expect(res.status).toBe(500);
    expect(await read(linked.id)).toEqual(linked);
  } finally {
    await env.DB.prepare("DROP TRIGGER refuse_delete").run();
    log.mockRestore();
  }
});

test("削除すると読めなくなり、変えることも完了にすることもできない", async () => {
  const created = await create();
  const remove = () =>
    send(path(`/${created.id}`), { method: "DELETE", cookie: USER1 });

  expect((await remove()).status).toBe(204);

  for (const res of [
    await get(path(`/${created.id}`)),
    await put(created),
    await setCompleted(created, true),
    await remove(),
  ]) {
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: "not_found" } });
  }
});

test("ほかのグループのTodoは、読めず、変えられず、完了にできず、消せない", async () => {
  const event = await createEvent();
  const created = await create({ eventId: event.id, dueDate: "2027-01-01" });
  const completed = await complete(await create({ eventId: event.id }));
  const other = await createGroup(USER2);
  const url = `/${created.id}`;

  // 相手のグループの番号でも、自分のグループの番号でも届かない。
  for (const groupId of [group.id, other.id]) {
    for (const res of [
      await send(path(url, groupId), { cookie: USER2 }),
      await send(path(url, groupId), {
        method: "PUT",
        cookie: USER2,
        body: { ...draft, title: "侵入", version: 1 },
      }),
      await send(path(`${url}/completion`, groupId), {
        method: "PUT",
        cookie: USER2,
        body: { completed: true },
      }),
      await send(path(url, groupId), { method: "DELETE", cookie: USER2 }),
      await send(eventPath(`/${event.id}/todos`, groupId), { cookie: USER2 }),
      await send(eventPath(`/${event.id}`, groupId), {
        method: "DELETE",
        cookie: USER2,
      }),
    ]) {
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: { code: "not_found" } });
    }
  }
  for (const list of [
    "/open",
    "/completed",
    "/due?from=2027-01-01&to=2027-01-31",
  ]) {
    const res = await send(path(list, other.id), { cookie: USER2 });
    expect(await res.json()).toMatchObject({ todos: [] });
  }
  expect(await read(created.id)).toEqual(created);
  expect(await read(completed.id)).toEqual(completed);
});

test("ほかのグループの予定とメンバーは指定できない", async () => {
  const created = await create();
  const other = await createGroup(USER2);
  const otherEvent = await createEvent(USER2, other.id);
  const member = {
    path: "memberId",
    message: "グループのメンバーを選んでください",
  };
  const event = {
    path: "eventId",
    message: "紐づく予定が見つかりません。選び直してください",
  };

  for (const [change, fields] of [
    [{ memberId: other.myMemberId }, [member]],
    [{ memberId: "no-such-member" }, [member]],
    [{ eventId: otherEvent.id }, [event]],
    [{ memberId: group.myMemberId, eventId: "no-such-event" }, [event]],
    [{ memberId: other.myMemberId, eventId: otherEvent.id }, [member, event]],
  ] as const) {
    for (const res of [await post(change), await put(created, change)]) {
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({
        error: { code: "validation_failed", fields },
      });
    }
  }
  expect(await count()).toBe(1);
  expect(await read(created.id)).toEqual(created);
});

test("誤った項目をすべて返し、何も保存しない", async () => {
  const invalid = { title: " ", dueDate: "2100-01-01" };
  const created = await create();

  for (const res of [await post(invalid), await put(created, invalid)]) {
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: {
        code: "validation_failed",
        fields: [
          { path: "title", message: "タイトルを入力してください" },
          { path: "dueDate", message: "締切日を正しく入力してください" },
        ],
      },
    });
  }
  const res = await send(path(`/${created.id}/completion`), {
    method: "PUT",
    cookie: USER1,
    body: { completed: "yes" },
  });
  expect(res.status).toBe(400);
  expect(await count()).toBe(1);
  expect(await read(created.id)).toEqual(created);
});

test("DBの制約が、別グループの予定とメンバーを断る", async () => {
  const other = await createGroup(USER2);
  const otherEvent = await createEvent(USER2, other.id);
  const insert = (
    groupId: string,
    memberId: string | null,
    eventId: string | null,
  ) =>
    env.DB.prepare(
      "INSERT INTO todos(id, group_id, member_id, event_id, title) VALUES('t1', ?, ?, ?, 'a')",
    )
      .bind(groupId, memberId, eventId)
      .run();

  for (const refused of [
    insert("none", null, null),
    insert(group.id, other.myMemberId, null),
    insert(group.id, null, otherEvent.id),
  ]) {
    await expect(refused).rejects.toThrow("FOREIGN KEY constraint failed");
  }

  await insert(group.id, group.myMemberId, (await createEvent()).id);
  expect(
    await env.DB.prepare("SELECT completed_at, version FROM todos").first(),
  ).toEqual({ completed_at: null, version: 1 });
});

test("DBで失敗しても、Todoの内容はログに出さない", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  await env.DB.prepare(
    "CREATE TRIGGER refuse_insert BEFORE INSERT ON todos BEGIN SELECT RAISE(ABORT, 'refused'); END",
  ).run();

  try {
    const res = await post({ title: "内緒のTodo" });

    expect(res.status).toBe(500);
    expect(log).toHaveBeenCalled();
    expect(log.mock.calls.flat().join(" ")).not.toContain("内緒のTodo");
  } finally {
    await env.DB.prepare("DROP TRIGGER refuse_insert").run();
    log.mockRestore();
  }
});

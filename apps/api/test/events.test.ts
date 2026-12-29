import { env } from "cloudflare:workers";
import type { Category, Event, Group } from "@lifelog/contract";
import { beforeEach, expect, test, vi } from "vitest";
import { send } from "./send";

const USER1 = "lifelog_local_user=user1%40example.com";
const USER2 = "lifelog_local_user=user2%40example.com";

const draft = {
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

const path = (rest = "", groupId = group.id) =>
  `/api/groups/${groupId}/events${rest}`;
const post = (change: object = {}, cookie = USER1, url = path()) =>
  send(url, {
    method: "POST",
    cookie,
    body: { id: crypto.randomUUID(), ...draft, ...change },
  });
const create = async (change: object = {}) => {
  const res = await post(change);
  expect(res.status).toBe(201);
  return res.json<Event>();
};
const put = (event: Event, change: object = {}) =>
  send(path(`/${event.id}`), {
    method: "PUT",
    cookie: USER1,
    body: { ...event, ...change },
  });
const createCategory = async (
  change: Partial<Category> = {},
  { cookie = USER1, groupId = group.id } = {},
) => {
  const res = await send(`/api/groups/${groupId}/categories`, {
    method: "POST",
    cookie,
    body: { kind: "event", name: "旅行", color: "sky", ...change },
  });
  expect(res.status).toBe(201);
  return res.json<Category>();
};
const setHidden = async ({ id }: Category, hidden: boolean) => {
  const res = await send(
    `/api/groups/${group.id}/categories/${id}/visibility`,
    { method: "PUT", cookie: USER1, body: { hidden } },
  );
  expect(res.status).toBe(200);
};
const read = (id: string) => send(path(`/${id}`), { cookie: USER1 });
const list = (from: string, to: string) =>
  send(path(`?from=${from}&to=${to}`), { cookie: USER1 });
const titles = async (from: string, to: string) => {
  const res = await list(from, to);
  expect(res.status).toBe(200);
  const { events } = await res.json<{ events: Event[] }>();
  return events.map((event) => event.title).sort();
};
const count = () =>
  env.DB.prepare("SELECT count(*) AS n FROM events").first("n");

beforeEach(async () => {
  for (const table of [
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

test("終日、時刻あり、複数日、繰り返しの予定を作成して読める", async () => {
  const changes = [
    { title: "終日" },
    {
      title: "時刻あり",
      memberId: group.myMemberId,
      startTime: "10:00",
      endTime: "11:30",
      location: "駅前",
      note: "持ち物\nタオル",
    },
    { title: "複数日", endDate: "2027-01-12" },
    {
      title: "繰り返し",
      recurrence: "weekly",
      recurrenceUntil: "2027-02-28",
    },
  ];

  for (const change of changes) {
    const created = await create(change);

    expect(created).toEqual({
      ...draft,
      ...change,
      category: null,
      id: expect.any(String),
      version: 1,
    });
    const res = await read(created.id);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(created);
  }
  expect(await titles("2027-01-01", "2027-01-31")).toEqual(
    changes.map((change) => change.title).sort(),
  );
});

test("前後の空白を除き、繰り返さないときの終了日は保存しない", async () => {
  const created = await create({
    title: "　旅行 ",
    location: " ",
    note: "",
    recurrenceUntil: "2027-03-01",
  });

  expect(created).toMatchObject({
    title: "旅行",
    location: null,
    note: null,
    recurrenceUntil: null,
  });
  expect(await (await read(created.id)).json()).toEqual(created);
});

test("期間の前に始まり、期間に入り込む予定も一覧に入る", async () => {
  await create({
    title: "前の月から",
    startDate: "2027-01-30",
    endDate: "2027-02-01",
  });
  await create({
    title: "前日まで",
    startDate: "2027-01-30",
    endDate: "2027-01-31",
  });
  await create({
    title: "最終日から",
    startDate: "2027-02-28",
    endDate: "2027-03-02",
  });
  // 最後の回は、終了日の1月30日に始まって2月1日まで続く。
  await create({
    title: "最後の回が入り込む",
    startDate: "2027-01-16",
    endDate: "2027-01-18",
    recurrence: "weekly",
    recurrenceUntil: "2027-01-30",
  });
  await create({
    title: "終了日のない繰り返し",
    startDate: "2020-05-05",
    endDate: "2020-05-05",
    recurrence: "yearly",
  });

  expect(await titles("2027-02-01", "2027-02-28")).toEqual(
    [
      "前の月から",
      "最終日から",
      "最後の回が入り込む",
      "終了日のない繰り返し",
    ].sort(),
  );
});

test("終わった繰り返しと、期間より後の予定は入らない", async () => {
  await create({
    title: "終わった繰り返し",
    startDate: "2027-01-01",
    endDate: "2027-01-02",
    recurrence: "daily",
    recurrenceUntil: "2027-01-30",
  });
  await create({
    title: "期間より後",
    startDate: "2027-03-01",
    endDate: "2027-03-01",
  });
  await create({
    title: "後から始まる繰り返し",
    startDate: "2027-03-01",
    endDate: "2027-03-01",
    recurrence: "daily",
  });

  expect(await titles("2027-02-01", "2027-02-28")).toEqual([]);
});

test("今は保存できない日付の繰り返しも、保存済みなら読める", async () => {
  const created = await create({
    title: "ずっと",
    startDate: "2027-01-01",
    endDate: "2027-01-03",
    recurrence: "monthly",
  });
  const recurrenceUntil = "2100-12-31";
  await env.DB.prepare("UPDATE events SET recurrence_until = ?")
    .bind(recurrenceUntil)
    .run();

  expect(await titles("2027-02-01", "2027-02-28")).toEqual(["ずっと"]);
  expect(await (await read(created.id)).json()).toEqual({
    ...created,
    recurrenceUntil,
  });
});

test("更新するとversionが上がり、全部の項目が変わる", async () => {
  const created = await create({ recurrence: "daily" });
  const trip = await createCategory({ name: "旅行", color: "sky" });
  const change = {
    title: "変更後",
    memberId: group.myMemberId,
    categoryId: trip.id,
    startDate: "2027-03-01",
    endDate: "2027-03-02",
    startTime: "23:00",
    endTime: "01:00",
    location: "海",
    note: "メモ",
    recurrence: "none",
    recurrenceUntil: null,
  };

  const res = await put(created, change);

  expect(res.status).toBe(200);
  const updated = await res.json<Event>();
  expect(updated).toEqual({
    ...change,
    category: { name: "旅行", color: "sky" },
    id: created.id,
    version: 2,
  });
  expect(await (await read(created.id)).json()).toEqual(updated);
});

test("古いversionの更新は409で、前の内容が残る", async () => {
  const created = await create();
  await put(created, { title: "先の変更" });

  const res = await put(created, { title: "後の変更" });

  expect(res.status).toBe(409);
  expect(await res.json()).toEqual({ error: { code: "version_conflict" } });
  expect(await (await read(created.id)).json()).toMatchObject({
    title: "先の変更",
    version: 2,
  });
});

test("同じversionで同時に更新すると、1つだけ成功し、もう1つは409になる", async () => {
  const created = await create();

  const responses = await Promise.all([
    put(created, { title: "一人目" }),
    put(created, { title: "二人目" }),
  ]);

  expect(responses.map((res) => res.status).sort()).toEqual([200, 409]);
  const winner = responses.find((res) => res.status === 200);
  expect(await (await read(created.id)).json()).toEqual(await winner?.json());
});

test("削除すると読めなくなり、もう一度消すと404になる", async () => {
  const created = await create();
  const remove = () =>
    send(path(`/${created.id}`), { method: "DELETE", cookie: USER1 });

  const res = await remove();

  expect(res.status).toBe(204);
  expect((await read(created.id)).status).toBe(404);
  expect((await remove()).status).toBe(404);
  const updated = await put(created, { title: "消えた後" });
  expect(updated.status).toBe(404);
  expect(await updated.json()).toEqual({ error: { code: "not_found" } });
});

test("ほかのグループの予定は、読めず、変えられず、消せない", async () => {
  const created = await create();
  const other = await createGroup(USER2);
  const url = `/${created.id}`;

  // 相手のグループの番号でも、自分のグループの番号でも届かない。
  for (const target of [path(url), path(url, other.id)]) {
    for (const res of [
      await send(target, { cookie: USER2 }),
      await send(target, {
        method: "PUT",
        cookie: USER2,
        body: { ...created, title: "侵入" },
      }),
      await send(target, { method: "DELETE", cookie: USER2 }),
    ]) {
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: { code: "not_found" } });
    }
  }
  const listed = await send(path("?from=2027-01-01&to=2027-01-31", other.id), {
    cookie: USER2,
  });
  expect(await listed.json()).toEqual({ events: [] });
  expect(await (await read(created.id)).json()).toEqual(created);
});

test("ほかのグループのメンバーは指定できない", async () => {
  const created = await create();
  const other = await createGroup(USER2);
  const refused = {
    error: {
      code: "validation_failed",
      fields: [
        { path: "memberId", message: "グループのメンバーを選んでください" },
      ],
    },
  };

  for (const memberId of [other.myMemberId, "no-such-member"]) {
    for (const res of [
      await post({ memberId }),
      await put(created, { memberId }),
    ]) {
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual(refused);
    }
  }
  expect(await count()).toBe(1);
  expect(await (await read(created.id)).json()).toEqual(created);
});

test("カテゴリの今の名前と色を、作成、一覧、1件、更新のどれでも返す", async () => {
  const trip = await createCategory({ name: "旅行", color: "sky" });
  const created = await create({ categoryId: trip.id });
  expect(created).toMatchObject({
    categoryId: trip.id,
    category: { name: "旅行", color: "sky" },
  });

  await send(`/api/groups/${group.id}/categories/${trip.id}`, {
    method: "PUT",
    cookie: USER1,
    body: { name: "遠出", color: "red" },
  });

  // カテゴリを変えても、予定のversionは変わらない。
  const renamed = { ...created, category: { name: "遠出", color: "red" } };
  expect(await (await read(created.id)).json()).toEqual(renamed);
  expect(await (await list("2027-01-01", "2027-01-31")).json()).toEqual({
    events: [renamed],
  });
  const res = await put(created, { title: "変更後" });
  expect(await res.json()).toEqual({
    ...renamed,
    title: "変更後",
    version: 2,
  });
  expect(
    await (await put(created, { version: 2, categoryId: null })).json(),
  ).toMatchObject({ categoryId: null, category: null, version: 3 });
});

const categoryRefused = {
  error: {
    code: "validation_failed",
    fields: [
      {
        path: "categoryId",
        message: "このカテゴリは使えません。選び直してください",
      },
    ],
  },
};

test("ほかのグループ、ほかの種類、非表示、ないカテゴリは選べない", async () => {
  const created = await create();
  const other = await createGroup(USER2);
  const hidden = await createCategory();
  await setHidden(hidden, true);
  const refused = [
    await createCategory({}, { cookie: USER2, groupId: other.id }),
    await createCategory({ kind: "expense" }),
    hidden,
    { id: "no-such-category" },
  ];

  for (const { id: categoryId } of refused) {
    for (const res of [
      await post({ categoryId }),
      await put(created, { categoryId }),
    ]) {
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual(categoryRefused);
    }
  }
  expect(await count()).toBe(1);
  expect(await (await read(created.id)).json()).toEqual(created);
});

test("付いているカテゴリが非表示になっても、そのまま保存できる。外すと、もう付けられない", async () => {
  const trip = await createCategory({ name: "旅行", color: "sky" });
  const created = await create({ categoryId: trip.id });
  await setHidden(trip, true);

  const kept = await put(created, { title: "変更後" });
  expect(kept.status).toBe(200);
  expect(await kept.json()).toMatchObject({
    title: "変更後",
    categoryId: trip.id,
    category: { name: "旅行", color: "sky" },
    version: 2,
  });

  const removed = await put(created, { version: 2, categoryId: null });
  expect(removed.status).toBe(200);
  const again = await put(created, { version: 3 });
  expect(again.status).toBe(400);
  expect(await again.json()).toEqual(categoryRefused);
});

test("メンバーとカテゴリの両方が正しくなければ、両方の理由を返す", async () => {
  const res = await post({ memberId: "none", categoryId: "none" });

  expect(res.status).toBe(400);
  const { error } = await res.json<{ error: { fields: { path: string }[] } }>();
  expect(error.fields.map(({ path }) => path)).toEqual([
    "memberId",
    "categoryId",
  ]);
});

test("メンバーだけが正しくなければ、付いたままの非表示のカテゴリは理由にしない", async () => {
  const trip = await createCategory({ name: "旅行", color: "sky" });
  const created = await create({ categoryId: trip.id });
  await setHidden(trip, true);

  const res = await put(created, { memberId: "none" });
  expect(res.status).toBe(400);
  const { error } = await res.json<{ error: { fields: { path: string }[] } }>();
  expect(error.fields.map(({ path }) => path)).toEqual(["memberId"]);
});

test("誤った項目をすべて返し、何も保存しない", async () => {
  const res = await post({ title: " ", endDate: "2027-01-09" });

  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({
    error: {
      code: "validation_failed",
      fields: [
        { path: "title", message: "予定名を入力してください" },
        { path: "endDate", message: "終了日は開始日以降にしてください" },
      ],
    },
  });
  expect(await count()).toBe(0);
});

test("2099年の最後まで続く予定が、2100年1月の期間にも入る", async () => {
  const last = { startDate: "2098-12-31", endDate: "2099-12-31" };
  await create({ ...last, title: "1回だけ" });
  await create({
    ...last,
    title: "毎月",
    recurrence: "monthly",
    recurrenceUntil: "2099-12-31",
  });

  expect(await titles("2099-11-29", "2100-01-09")).toEqual(["1回だけ", "毎月"]);
  // 最後の回は2100-12-31まで続く。
  expect(await titles("2100-12-31", "2100-12-31")).toEqual(["毎月"]);
  expect(await titles("2101-01-01", "2101-01-01")).toEqual([]);
});

test("カレンダーに出せない日付は、追加でも更新でも断る", async () => {
  const created = await create();
  const invalid = {
    startDate: "1999-12-31",
    endDate: "2100-01-01",
    recurrence: "yearly",
    recurrenceUntil: "2100-01-01",
  };

  for (const res of [await post(invalid), await put(created, invalid)]) {
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: {
        code: "validation_failed",
        fields: [
          { path: "startDate", message: "開始日を正しく入力してください" },
          { path: "endDate", message: "終了日を正しく入力してください" },
          {
            path: "recurrenceUntil",
            message: "繰り返しの終了日を正しく入力してください",
          },
        ],
      },
    });
  }
  expect(await count()).toBe(1);
  expect(await (await read(created.id)).json()).toEqual(created);
});

test("項目がなければ、項目ごとの理由を返す", async () => {
  const res = await send(path(), { method: "POST", cookie: USER1, body: {} });

  expect(res.status).toBe(400);
  const { error } = await res.json<{
    error: { fields: { path: string; message: string }[] };
  }>();
  expect(error.fields.map((field) => field.path).sort()).toEqual(
    ["id", ...Object.keys(draft)].sort(),
  );
  expect(error.fields).toContainEqual({
    path: "title",
    message: "予定名を入力してください",
  });
});

test.each([
  ["", ["from", "to"]],
  ["?from=2027-01-01", ["to"]],
  ["?from=2027-02-29&to=2027-03-01", ["from"]],
  ["?from=2027-01-01&to=abc", ["to"]],
  ["?from=abc&to=2027-01-01", ["from"]],
  ["?from=2027-01-02&to=2027-01-01", ["to"]],
  ["?from=2027-01-01&to=2027-04-11", ["to"]],
])("期間が正しくなければ断る: %s", async (query, paths) => {
  const res = await send(path(query), { cookie: USER1 });

  expect(res.status).toBe(400);
  const { error } = await res.json<{
    error: { code: string; fields: { path: string }[] };
  }>();
  expect(error.code).toBe("validation_failed");
  expect(error.fields.map((field) => field.path)).toEqual(paths);
});

test("期間は100日まで読める", async () => {
  expect((await list("2027-01-01", "2027-04-10")).status).toBe(200);
});

test("DBの制約が、終了日が前の予定と、別グループのメンバーを断る", async () => {
  const other = await createGroup(USER2);
  const insert = (change: Record<string, string | null>) => {
    const row: Record<string, string | null> = {
      id: "e1",
      group_id: group.id,
      title: "a",
      start_date: "2027-01-02",
      end_date: "2027-01-02",
      ...change,
    };
    const columns = Object.keys(row);
    return env.DB.prepare(
      `INSERT INTO events(${columns}) VALUES(${columns.map(() => "?")})`,
    )
      .bind(...Object.values(row))
      .run();
  };

  const invalid: Record<string, string>[] = [
    { end_date: "2027-01-01" },
    { start_time: "10:00" },
    { start_time: "10:00", end_time: "10:00" },
    { recurrence: "hourly" },
    { recurrence_until: "2027-01-01" },
  ];
  for (const change of invalid) {
    await expect(insert(change)).rejects.toThrow("CHECK constraint failed");
  }
  await expect(insert({ member_id: other.myMemberId })).rejects.toThrow(
    "FOREIGN KEY constraint failed",
  );
  await expect(insert({ group_id: "none" })).rejects.toThrow(
    "FOREIGN KEY constraint failed",
  );

  await insert({ member_id: group.myMemberId });
  expect(
    await env.DB.prepare("SELECT recurrence, version FROM events").first(),
  ).toEqual({ recurrence: "none", version: 1 });
});

test("DBで失敗しても、予定の内容はログに出さない", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const failing = new Proxy(env.DB, {
    get: (db, key) => {
      if (key !== "prepare") return Reflect.get(db, key).bind(db);
      return (sql: string) =>
        db.prepare(
          sql.startsWith('insert into "events"')
            ? "SELECT * FROM missing"
            : sql,
        );
    },
  });

  const res = await send(path(), {
    method: "POST",
    cookie: USER1,
    body: { id: crypto.randomUUID(), ...draft, title: "内緒の予定" },
    db: failing,
  });

  expect(res.status).toBe(500);
  expect(log.mock.calls.flat().join(" ")).not.toContain("内緒の予定");
  log.mockRestore();
});

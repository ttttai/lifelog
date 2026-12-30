import { env } from "cloudflare:workers";
import {
  CATEGORY_COLORS,
  type CategoriesResponse,
  type Category,
  type Group,
} from "@lifelog/contract";
import { beforeEach, expect, test, vi } from "vitest";
import { send } from "./send";

const USER1 = "lifelog_local_user=user1%40example.com";
const USER2 = "lifelog_local_user=user2%40example.com";

const draft = { kind: "event", name: "旅行", color: "teal" };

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
  `/api/groups/${groupId}/categories${rest}`;
const post = (change: object = {}) =>
  send(path(), {
    method: "POST",
    cookie: USER1,
    body: { ...draft, ...change },
  });
const put = (rest: string, body: object) =>
  send(path(rest), { method: "PUT", cookie: USER1, body });
const create = async (change: object = {}) => {
  const res = await post(change);
  expect(res.status).toBe(201);
  return res.json<Category>();
};
const createNamed = async (...names: string[]) => {
  const created: Category[] = [];
  for (const name of names) created.push(await create({ name }));
  return created;
};
const setHidden = async ({ id }: Category, hidden: boolean) => {
  const res = await put(`/${id}/visibility`, { hidden });
  expect(res.status).toBe(200);
  return res.json<Category>();
};
const reorder = (categoryIds: string[], kind = "event") =>
  put("/order", { kind, categoryIds });
const list = async (kind = "event") => {
  const res = await send(path(`?kind=${kind}`), { cookie: USER1 });
  expect(res.status).toBe(200);
  return (await res.json<CategoriesResponse>()).categories;
};
const names = async (kind?: string) =>
  (await list(kind)).map((category) => category.name);
const idsOf = (categories: Category[]) => categories.map(({ id }) => id);
// APIを通さずに、並び順が0からcount-1までのカテゴリを入れる。
const fill = (count: number) =>
  env.DB.batch(
    Array.from({ length: count }, (_, i) =>
      env.DB.prepare(
        "INSERT INTO categories(id, group_id, kind, name, color, sort_order) VALUES(?, ?, 'event', 'a', 'red', ?)",
      ).bind(`c${i}`, group.id, i),
    ),
  );
const expectNotFound = async (res: Response) => {
  expect(res.status).toBe(404);
  expect(await res.json()).toEqual({ error: { code: "not_found" } });
};
const expectConflict = async (res: Response) => {
  expect(res.status).toBe(409);
  expect(await res.json()).toEqual({ error: { code: "version_conflict" } });
};
const expectTooMany = async (res: Response) => {
  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({
    error: {
      code: "validation_failed",
      fields: [
        {
          path: "name",
          message: "カテゴリは、非表示のものも含めて100件までです",
        },
      ],
    },
  });
};

beforeEach(async () => {
  for (const table of ["categories", "memberships", "groups", "users"]) {
    await env.DB.prepare(`DELETE FROM ${table}`).run();
  }
  group = await createGroup(USER1);
  // 最初から入っているカテゴリは、groups.test.tsで確かめる。
  await env.DB.prepare("DELETE FROM categories").run();
});

test("作成すると一番後ろに入り、種類ごとに分かれて返る", async () => {
  expect(await list()).toEqual([]);

  const first = await create();
  const food = await create({ kind: "expense", name: "食費", color: "red" });
  const second = await create({ name: "　仕事 ", color: "slate" });
  const salary = await create({ kind: "income", name: "給与", color: "blue" });

  expect(first).toEqual({ ...draft, id: expect.any(String), hidden: false });
  expect(second).toEqual({
    id: expect.any(String),
    kind: "event",
    name: "仕事",
    color: "slate",
    hidden: false,
  });
  expect(await list()).toEqual([first, second]);
  expect(await list("expense")).toEqual([food]);
  expect(await list("income")).toEqual([salary]);
});

test("用意した24色は、どれも保存できる", async () => {
  for (const color of CATEGORY_COLORS) await create({ color });

  expect((await list()).map(({ color }) => color)).toEqual([
    ...CATEGORY_COLORS,
  ]);
});

test("名前と色を変えられる", async () => {
  const [first, second] = await createNamed("旅行", "仕事");
  if (!first || !second) throw new Error("カテゴリがない");
  const hidden = await setHidden(first, true);

  const res = await put(`/${first.id}`, { name: " 家族旅行 ", color: "pink" });

  expect(res.status).toBe(200);
  const updated = await res.json();
  expect(updated).toEqual({ ...hidden, name: "家族旅行", color: "pink" });
  expect(await list()).toEqual([updated, second]);
});

test("非表示にして戻すと、元の並びに出る", async () => {
  const created = await createNamed("A", "B", "C");
  const target = created[1];
  if (!target) throw new Error("カテゴリがない");

  expect(await setHidden(target, true)).toEqual({ ...target, hidden: true });
  expect(await list()).toEqual(
    created.map((category) => ({ ...category, hidden: category === target })),
  );

  expect(await setHidden(target, false)).toEqual(target);
  expect(await list()).toEqual(created);
});

test("すでに同じ表示の状態なら、成功して何も変えない", async () => {
  const created = await create();
  expect(await setHidden(created, false)).toEqual(created);

  await setHidden(created, true);
  const hiddenAt = "2027-01-01T00:00:00.000Z";
  await env.DB.prepare("UPDATE categories SET hidden_at = ?")
    .bind(hiddenAt)
    .run();

  expect(await setHidden(created, true)).toEqual({ ...created, hidden: true });
  expect(
    await env.DB.prepare("SELECT hidden_at FROM categories").first("hidden_at"),
  ).toBe(hiddenAt);
});

test("並び替えると、その順で返る", async () => {
  const [a, b, c] = await createNamed("A", "B", "C");
  if (!a || !b || !c) throw new Error("カテゴリがない");
  const hidden = await setHidden(b, true);
  const food = await create({ kind: "expense", name: "食費" });

  const res = await reorder(idsOf([c, b, a]));

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ categories: [c, hidden, a] });
  expect(await list()).toEqual([c, hidden, a]);
  expect(await list("expense")).toEqual([food]);

  await create({ name: "D" });
  expect(await names()).toEqual(["C", "B", "A", "D"]);
});

test("1件もない種類は、空の並びを受け付ける", async () => {
  const res = await reorder([]);

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ categories: [] });
});

test("上限の100件でも並び替えられる", async () => {
  await fill(100);
  const reversed = idsOf(await list()).reverse();

  expect((await reorder(reversed)).status).toBe(200);
  expect(idsOf(await list())).toEqual(reversed);
});

test("足りない、余分、重なりのある並びは409で断り、並びを変えない", async () => {
  const created = await createNamed("A", "B", "C");
  const [a, b, c] = idsOf(created);
  const { id: food } = await create({ kind: "expense", name: "食費" });
  if (!a || !b || !c) throw new Error("カテゴリがない");

  for (const ids of [
    [],
    [c, b],
    [c, b, a, "no-such-category"],
    [c, b, "no-such-category"],
    [c, b, a, food],
    [c, b, food],
    [c, b, b],
    [c, b, a, a],
  ]) {
    await expectConflict(await reorder(ids));
  }
  await expectConflict(await reorder([a, b, c], "income"));

  expect(await list()).toEqual(created);
});

test("並び替えている間に相手が足すと、並びを上書きせずに409で断る", async () => {
  const created = await createNamed("A", "B");
  const reversed = idsOf(created).reverse();
  // 並び替えの書き込みの直前に、相手の追加を割り込ませる。
  let added: Category | undefined;
  const db = new Proxy(env.DB, {
    get(target, key) {
      if (key === "batch") {
        return async (statements: D1PreparedStatement[]) => {
          added = await create({ name: "相手の追加" });
          return target.batch(statements);
        };
      }
      const value = Reflect.get(target, key);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });

  const res = await send(path("/order"), {
    method: "PUT",
    cookie: USER1,
    body: { kind: "event", categoryIds: reversed },
    db,
  });

  await expectConflict(res);
  expect(added).toBeDefined();
  expect(await list()).toEqual([...created, added]);
});

test("orderは、カテゴリの番号ではなく並び替えとして扱う", async () => {
  // 番号がorderのカテゴリがあっても、名前の変更にはならない。
  await env.DB.prepare(
    "INSERT INTO categories(id, group_id, kind, name, color, sort_order) VALUES('order', ?, 'event', 'A', 'red', 0)",
  )
    .bind(group.id)
    .run();

  const res = await put("/order", { name: "変更後", color: "blue" });

  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({
    error: {
      code: "validation_failed",
      fields: [
        { path: "kind", message: "カテゴリの種類を正しく指定してください" },
        { path: "categoryIds", message: "並び順を正しく指定してください" },
      ],
    },
  });
  expect(await names()).toEqual(["A"]);
});

test("同時に作っても、並び順が重ならない", async () => {
  const responses = await Promise.all(
    Array.from({ length: 10 }, (_, i) => post({ name: `${i}` })),
  );

  expect(responses.map((res) => res.status)).toEqual(Array(10).fill(201));
  const { results } = await env.DB.prepare(
    "SELECT sort_order FROM categories ORDER BY sort_order",
  ).all<{ sort_order: number }>();
  expect(results.map((row) => row.sort_order)).toEqual([
    0, 1, 2, 3, 4, 5, 6, 7, 8, 9,
  ]);
});

test("101件目は断る", async () => {
  await fill(99);
  // 非表示のものも数える。
  await env.DB.prepare(
    "UPDATE categories SET hidden_at = '2027-01-01T00:00:00.000Z' WHERE id = 'c0'",
  ).run();
  await create();

  await expectTooMany(await post());

  expect(await list()).toHaveLength(100);
  // ほかの種類には作れる。
  await create({ kind: "expense" });
});

test("ほかのグループの件数は、上限に数えない", async () => {
  await fill(100);
  const other = await createGroup(USER2);

  const res = await send(path("", other.id), {
    method: "POST",
    cookie: USER2,
    body: draft,
  });

  expect(res.status).toBe(201);
});

test("同時に作っても、100件を超えない", async () => {
  await fill(98);

  const responses = await Promise.all(Array.from({ length: 5 }, () => post()));

  const refused = responses.filter((res) => res.status !== 201);
  expect(refused).toHaveLength(3);
  for (const res of refused) await expectTooMany(res);
  expect(await list()).toHaveLength(100);
});

test("ほかのグループにカテゴリがあっても、自分の並びだけを変えられる", async () => {
  const created = await createNamed("A", "B");
  const other = await createGroup(USER2);
  const ofOther = (method: "GET" | "POST", rest: string, body?: object) =>
    send(path(rest, other.id), { method, cookie: USER2, body });
  const res = await ofOther("POST", "", draft);
  expect(res.status).toBe(201);
  const categories = [await res.json<Category>()];

  expect((await reorder(idsOf(created).toReversed())).status).toBe(200);
  expect(await names()).toEqual(["B", "A"]);
  const own = await ofOther("GET", "?kind=event");
  expect(await own.json()).toEqual({ categories });
});

test("ほかのグループのカテゴリは、読めず、変えられず、並びにも入れられない", async () => {
  const created = await createNamed("A", "B");
  const ids = idsOf(created);
  const other = await createGroup(USER2);
  const sendAsOther = (rest: string, groupId: string, body?: object) =>
    send(path(rest, groupId), {
      method: body ? "PUT" : "GET",
      cookie: USER2,
      body,
    });

  // 相手のグループの番号でも、自分のグループの番号でも届かない。
  for (const groupId of [group.id, other.id]) {
    await expectNotFound(
      await sendAsOther(`/${ids[0]}`, groupId, { name: "侵入", color: "red" }),
    );
    await expectNotFound(
      await sendAsOther(`/${ids[0]}/visibility`, groupId, { hidden: true }),
    );
  }
  const order = { kind: "event", categoryIds: ids.toReversed() };
  await expectNotFound(await sendAsOther("?kind=event", group.id));
  await expectNotFound(await sendAsOther("/order", group.id, order));
  await expectConflict(await sendAsOther("/order", other.id, order));
  const own = await sendAsOther("?kind=event", other.id);
  expect(await own.json()).toEqual({ categories: [] });

  expect(await list()).toEqual(created);
});

test("ないカテゴリは変えられない", async () => {
  await expectNotFound(
    await put("/no-such-category", { name: "A", color: "red" }),
  );
  await expectNotFound(
    await put("/no-such-category/visibility", { hidden: true }),
  );
});

test("誤った項目を断り、何も保存しない", async () => {
  const created = await create();
  const invalid = async (res: Response, ...paths: string[]) => {
    expect(res.status).toBe(400);
    const { error } = await res.json<{
      error: { code: string; fields: { path: string }[] };
    }>();
    expect(error.code).toBe("validation_failed");
    expect(error.fields.map((field) => field.path)).toEqual(paths);
  };

  for (const res of [
    await post({ name: "　" }),
    await put(`/${created.id}`, { name: "あ".repeat(21), color: "red" }),
  ]) {
    await invalid(res, "name");
  }
  await invalid(await post({ color: "#0d9488" }), "color");
  await invalid(await put(`/${created.id}`, { name: "A" }), "color");
  await invalid(await post({ kind: "todo" }), "kind");
  await invalid(await put(`/${created.id}/visibility`, {}), "hidden");
  for (const query of ["", "?kind=todo"]) {
    await invalid(await send(path(query), { cookie: USER1 }), "kind");
  }

  expect(await list()).toEqual([created]);
});

test("DBの制約が、ない種類、ない色、ないグループを断る", async () => {
  const insert = (groupId: string, kind: string, color: string) =>
    env.DB.prepare(
      "INSERT INTO categories(id, group_id, kind, name, color, sort_order) VALUES('c1', ?, ?, 'a', ?, 0)",
    )
      .bind(groupId, kind, color)
      .run();

  await expect(insert(group.id, "todo", "red")).rejects.toThrow(
    "CHECK constraint failed: categories_kind",
  );
  await expect(insert(group.id, "event", "#dc2626")).rejects.toThrow(
    "CHECK constraint failed: categories_color",
  );
  await expect(insert("none", "event", "red")).rejects.toThrow(
    "FOREIGN KEY constraint failed",
  );
});

test("DBで失敗しても、カテゴリの名前はログに出さない", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  await env.DB.prepare(
    "CREATE TRIGGER refuse_insert BEFORE INSERT ON categories BEGIN SELECT RAISE(ABORT, 'refused'); END",
  ).run();

  try {
    const res = await post({ name: "内緒のカテゴリ" });

    expect(res.status).toBe(500);
    expect(log).toHaveBeenCalled();
    expect(log.mock.calls.flat().join(" ")).not.toContain("内緒のカテゴリ");
  } finally {
    await env.DB.prepare("DROP TRIGGER refuse_insert").run();
    log.mockRestore();
  }
});

import { expect, test } from "vitest";
import { LoginRequired } from "../../src/lifelog/errors";
import { recordId } from "../../src/records/record-id";
import {
  apiError,
  connect,
  fakeLifelog,
  GROUP_ID,
  type Sent,
} from "../fake-api";

const event = (title: string, sourceId?: string) => ({
  title,
  startDate: "2027-01-10",
  ...(sourceId === undefined ? {} : { sourceId }),
});
const saved = { "POST events": ({ body }: Sent) => body as object };

test("1件は、すぐに保存する", async () => {
  const fake = fakeLifelog(saved);
  const { call } = await connect(fake);
  const { data } = await call("add_events", { events: [event("歯医者")] });
  expect(data).toMatchObject({
    status: "done",
    results: [{ index: 0, status: "saved", id: expect.any(String) }],
  });
  expect(fake.writes()).toHaveLength(1);
});

test("2件以上は、確かめてから保存する", async () => {
  const fake = fakeLifelog(saved);
  const { call } = await connect(fake);
  const events = [event("歯医者"), event("美容院")];

  const first = await call("add_events", { events });
  expect(first.data).toMatchObject({
    status: "needs_confirmation",
    records: [{ title: "歯医者" }, { title: "美容院" }],
  });
  expect(fake.writes()).toEqual([]);

  const second = await call("add_events", { events, confirmed: true });
  expect(second.data).toMatchObject({
    results: [{ status: "saved" }, { status: "saved" }],
  });
  expect(fake.writes()).toHaveLength(2);
});

test("1件でも誤りがあれば、何も保存しない", async () => {
  const fake = fakeLifelog(saved);
  const { call } = await connect(fake);
  const { data } = await call("add_events", {
    events: [event("歯医者"), event("")],
    confirmed: true,
  });
  expect(data).toEqual({
    status: "invalid",
    errors: [{ index: 1, path: "title", message: "予定名を入力してください" }],
  });
  expect(fake.writes()).toEqual([]);
});

test("登録済みの記録は、変えずに知らせる", async () => {
  const id = recordId(GROUP_ID, "event", "notion:1");
  const fake = fakeLifelog({ ...saved, [`GET events/${id}`]: { id } });
  const { call } = await connect(fake);
  const { data } = await call("add_events", {
    events: [event("歯医者", "notion:1"), event("美容院", "notion:2")],
    confirmed: true,
  });
  expect(data).toMatchObject({
    results: [{ status: "already_exists", id }, { status: "saved" }],
  });
  expect(fake.writes()).toMatchObject([{ body: { title: "美容院" } }]);
});

test("同じ元の番号が2つあれば、何も保存しない", async () => {
  const fake = fakeLifelog(saved);
  const { call } = await connect(fake);
  const { data } = await call("add_events", {
    events: [event("歯医者", "notion:1"), event("美容院", "notion:1")],
    confirmed: true,
  });
  expect(data).toMatchObject({
    status: "invalid",
    errors: [{ index: 1, path: "sourceId" }],
  });
  expect(fake.writes()).toEqual([]);
});

test("101件は受け付けない", async () => {
  const fake = fakeLifelog(saved);
  const { call } = await connect(fake);
  const events = Array.from({ length: 101 }, () => event("歯医者"));
  const { isError } = await call("add_events", { events, confirmed: true });
  expect(isError).toBe(true);
  expect(fake.sent).toEqual([]);
});

const three = {
  events: [event("1"), event("2"), event("3")],
  confirmed: true,
};

test("1件をAPIが断っても、残りを保存する", async () => {
  const fake = fakeLifelog({
    "POST events": ({ body }) =>
      (body as { title: string }).title === "2"
        ? apiError(400, "validation_failed", [
            { path: "categoryId", message: "このカテゴリは使えません" },
          ])
        : (body as object),
  });
  const { call } = await connect(fake);
  const { data } = await call("add_events", three);
  expect(data).toMatchObject({
    results: [
      { status: "saved" },
      {
        status: "failed",
        message: expect.stringContaining("このカテゴリは使えません"),
      },
      { status: "saved" },
    ],
  });
});

test("つながらなくなったら止め、保存できたか確かめるように返す", async () => {
  const fake = fakeLifelog({
    "POST events": ({ body }) => {
      if ((body as { title: string }).title === "2") throw new Error("切れた");
      return body as object;
    },
  });
  const { call } = await connect(fake);
  const { data } = await call("add_events", three);
  expect(data).toMatchObject({
    results: [
      { status: "saved" },
      { status: "failed", message: expect.stringContaining("一覧で確かめて") },
      { index: 2, status: "not_run" },
    ],
  });
});

test("途中でログインが切れたら止める", async () => {
  let posts = 0;
  const fake = fakeLifelog({
    "POST events": ({ body }) => {
      posts += 1;
      return body as object;
    },
  });
  const { call } = await connect(fake, {
    headers: async () => {
      if (posts === 1) throw new LoginRequired();
      return {};
    },
  });
  const { data } = await call("add_events", three);
  expect(data).toMatchObject({
    results: [
      { status: "saved" },
      { status: "failed", message: expect.stringContaining("ログイン") },
      { status: "not_run" },
    ],
  });
});

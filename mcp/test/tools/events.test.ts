import { expect, test } from "vitest";
import { apiError, connect, fakeLifelog, ME, type Sent } from "../fake-api";

const event = {
  id: "event-1",
  version: 3,
  title: "歯医者",
  memberId: ME,
  categoryId: "cat-event",
  startDate: "2027-01-10",
  endDate: "2027-01-10",
  startTime: "10:00",
  endTime: "11:00",
  location: "駅前",
  note: "保険証",
  recurrence: "none",
  recurrenceUntil: null,
  category: { name: "仕事", color: "red" },
};

test("省いた項目は、全員の終日の予定になる", async () => {
  const fake = fakeLifelog({
    "POST events": ({ body }: Sent) => body as object,
  });
  const { call } = await connect(fake);
  await call("add_events", {
    events: [{ title: "旅行", startDate: "2027-01-10" }],
  });
  expect(fake.writes()[0]?.body).toEqual({
    id: expect.any(String),
    title: "旅行",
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
  });
});

test("指定した項目だけを変える", async () => {
  const fake = fakeLifelog({
    "GET events/event-1": event,
    "PUT events/event-1": { ...event, title: "眼科", note: null, version: 4 },
  });
  const { call } = await connect(fake);
  const { data } = await call("update_event", {
    id: "event-1",
    title: "眼科",
    note: null,
  });
  const { id, category, ...draft } = event;
  expect(fake.writes()).toEqual([
    {
      method: "PUT",
      path: "events/event-1",
      body: { ...draft, title: "眼科", note: null },
    },
  ]);
  expect(data).toMatchObject({ title: "眼科", version: 4 });
});

test("変えた結果が正しくなければ、保存しない", async () => {
  const fake = fakeLifelog({ "GET events/event-1": event });
  const { call } = await connect(fake);
  const result = await call("update_event", { id: "event-1", endTime: null });
  expect(result).toMatchObject({
    isError: true,
    text: "終了時刻を入力してください",
  });
  expect(fake.writes()).toEqual([]);
});

test("ほかの変更が先にあれば、上書きせずに知らせる", async () => {
  const fake = fakeLifelog({
    "GET events/event-1": event,
    "PUT events/event-1": apiError(409, "version_conflict"),
  });
  const { call } = await connect(fake);
  const result = await call("update_event", { id: "event-1", title: "眼科" });
  expect(result.isError).toBe(true);
  expect(result.text).toContain("ほかの変更が先に保存されました");
  expect(fake.writes()).toHaveLength(1);
});

test("知らない項目は、無視せずに断る", async () => {
  const fake = fakeLifelog({ "GET events/event-1": event });
  const { call } = await connect(fake);
  const { isError } = await call("update_event", {
    id: "event-1",
    name: "眼科",
  });
  expect(isError).toBe(true);
  expect(fake.sent).toEqual([]);
});

test("書き換える道具だとわかる印が付く", async () => {
  const { client } = await connect(fakeLifelog());
  const { tools } = await client.listTools();
  const writing = tools.filter(({ name }) => !/^(get|list)_/.test(name));
  expect(writing.length).toBeGreaterThan(0);
  for (const { name, annotations } of writing) {
    expect(annotations, name).toMatchObject({
      readOnlyHint: false,
      destructiveHint: name.startsWith("delete_"),
    });
  }
});

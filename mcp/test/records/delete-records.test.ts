import { expect, test } from "vitest";
import { connect, fakeLifelog } from "../fake-api";

const deleted = () => new Response(null, { status: 204 });
const records = {
  "GET events/a": { id: "a", title: "歯医者" },
  "GET events/b": { id: "b", title: "美容院" },
};

test("削除は、1件でも内容を見せてから行う", async () => {
  const fake = fakeLifelog({ ...records, "DELETE events/a": deleted });
  const { call } = await connect(fake);

  const first = await call("delete_events", { ids: ["a"] });
  expect(first.data).toMatchObject({
    status: "needs_confirmation",
    records: [{ id: "a", record: { title: "歯医者" } }],
  });
  expect(fake.writes()).toEqual([]);

  const second = await call("delete_events", { ids: ["a"], confirmed: true });
  expect(second.data).toMatchObject({
    status: "done",
    results: [{ id: "a", status: "deleted" }],
  });
  expect(fake.writes()).toMatchObject([{ method: "DELETE", path: "events/a" }]);
});

test("見つからない記録があっても、残りの内容を見せる", async () => {
  const { call } = await connect(fakeLifelog(records));
  const { data } = await call("delete_events", { ids: ["x", "b"] });
  expect(data).toMatchObject({
    records: [
      { id: "x", message: expect.stringContaining("見つかりません") },
      { id: "b", record: { title: "美容院" } },
    ],
  });
});

test("1件を削除できなくても、残りを削除する", async () => {
  const fake = fakeLifelog({ "DELETE events/b": deleted });
  const { call } = await connect(fake);
  const { data } = await call("delete_events", {
    ids: ["x", "b", "b"],
    confirmed: true,
  });
  expect(data).toMatchObject({
    results: [
      { id: "x", status: "failed" },
      { id: "b", status: "deleted" },
    ],
  });
  // 同じ番号は、1回だけ削除する。
  expect(fake.writes()).toHaveLength(2);
});

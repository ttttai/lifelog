import { expect, test } from "vitest";
import { connect, fakeLifelog, type Sent } from "../fake-api";

const saved = {
  "POST categories": ({ body }: Sent) => ({
    ...(body as object),
    id: "cat-new",
    hidden: false,
  }),
};

test("カテゴリを追加する", async () => {
  const fake = fakeLifelog(saved);
  const { call } = await connect(fake);
  const input = { kind: "expense", name: "ペット", color: "teal" };
  const { data } = await call("add_category", input);
  expect(data).toMatchObject({ status: "saved", category: { id: "cat-new" } });
  expect(fake.writes()).toMatchObject([{ body: input }]);
});

test("同じ名前があれば追加せず、非表示かどうかも返す", async () => {
  const fake = fakeLifelog(saved);
  const { call } = await connect(fake);
  const { data } = await call("add_category", {
    kind: "income",
    name: " 給与 ",
    color: "teal",
  });
  expect(data).toMatchObject({
    status: "already_exists",
    category: { id: "cat-salary", hidden: true },
  });
  expect(fake.writes()).toEqual([]);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { groupIdsIn, startReceiver } from "./line-group-receiver.mjs";

const event = (type, source) => ({ type, source });
const group = (groupId) => ({ type: "group", groupId });

test("グループのIDだけを取り出し、個人のトークと退出は除く", () => {
  const body = JSON.stringify({
    events: [
      event("join", group("g1")),
      { ...event("message", group("g2")), message: { text: "会話" } },
      event("message", { type: "user", userId: "u1" }),
      event("leave", group("g3")),
      null,
    ],
  });
  assert.deepEqual(groupIdsIn(body), ["g1", "g2"]);
});

for (const body of ["", "{", "{}", "null", '{"events":1}']) {
  test(`形の違う内容は捨てる: ${body}`, () => {
    assert.deepEqual(groupIdsIn(body), []);
  });
}

test("決めたパスだけで受け取る", async () => {
  const found = [];
  const receiver = await startReceiver((id) => found.push(id));
  try {
    const post = async (path) => {
      const response = await fetch(`${receiver.origin}${path}`, {
        method: "POST",
        body: JSON.stringify({ events: [event("join", group("g1"))] }),
      });
      return response.status;
    };
    assert.equal(await post("/"), 404);
    assert.deepEqual(found, []);
    assert.equal(await post(receiver.path), 200);
    assert.deepEqual(found, ["g1"]);
  } finally {
    receiver.close();
  }
});

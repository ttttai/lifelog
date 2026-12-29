import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import { createD1UserRepository } from "./d1-user-repository";

test("大文字と小文字が違うメールアドレスは同じ利用者になる", async () => {
  let count = 0;
  const users = createD1UserRepository(env.DB, {
    clock: { now: () => new Date("2026-12-29T00:00:00.000Z") },
    ids: { next: () => `u${++count}` },
  });

  const first = await users.findOrCreateByEmail("User1@Example.COM");
  const second = await users.findOrCreateByEmail("user1@example.com");

  expect(first).toEqual({ id: "u1", email: "user1@example.com" });
  expect(second).toEqual(first);
});

test("登録済みの利用者を調べるときは、DBに書き込まない", async () => {
  const queries: string[] = [];
  const db = {
    prepare: (query: string) => {
      queries.push(query);
      return env.DB.prepare(query);
    },
  } as D1Database;
  const users = createD1UserRepository(db, {
    clock: { now: () => new Date("2026-12-29T00:00:00.000Z") },
    ids: { next: () => crypto.randomUUID() },
  });
  const created = await users.findOrCreateByEmail("known@example.com");
  queries.length = 0;

  const found = await users.findOrCreateByEmail("known@example.com");

  expect(found).toEqual(created);
  expect(queries).not.toHaveLength(0);
  for (const query of queries) {
    expect(query).toMatch(/^select /i);
  }
});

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

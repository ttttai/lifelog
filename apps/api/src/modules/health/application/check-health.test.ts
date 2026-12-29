import { expect, test } from "vitest";
import { checkHealth } from "./check-health";

test("DBにつながればok", async () => {
  expect(await checkHealth({ database: { ping: async () => {} } })).toEqual({
    status: "ok",
    database: "ok",
  });
});

test("DBにつながらなければdegraded", async () => {
  const database = {
    ping: async () => {
      throw new Error("down");
    },
  };

  expect(await checkHealth({ database })).toEqual({
    status: "degraded",
    database: "unavailable",
  });
});

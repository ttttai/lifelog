import { expect, test } from "vitest";
import { MAX_GROUP_MEMBERS, memberColor } from "./member-color";

test("色は参加した順に青、赤", () => {
  expect(memberColor(0)).toBe("blue");
  expect(memberColor(1)).toBe("rose");
});

test("2人までなので、3人目の色はない", () => {
  expect(MAX_GROUP_MEMBERS).toBe(2);
  expect(() => memberColor(MAX_GROUP_MEMBERS)).toThrow();
});

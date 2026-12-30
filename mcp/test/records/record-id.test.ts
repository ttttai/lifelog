import { createEventRequestSchema } from "@lifelog/contract";
import { expect, test } from "vitest";
import { recordId } from "../../src/records/record-id";

test("同じ元の番号からは、同じ番号を作る", () => {
  expect(recordId("group-1", "event", "notion:1")).toBe(
    recordId("group-1", "event", "notion:1"),
  );
});

test("グループ、種類、元の番号のどれかが違えば、別の番号になる", () => {
  const ids = [
    recordId("group-1", "event", "notion:1"),
    recordId("group-2", "event", "notion:1"),
    recordId("group-1", "todo", "notion:1"),
    recordId("group-1", "event", "notion:2"),
  ];
  expect(new Set(ids).size).toBe(4);
});

test("元の番号がなければ、毎回違う番号になる", () => {
  expect(recordId("group-1", "event", undefined)).not.toBe(
    recordId("group-1", "event", undefined),
  );
});

test("APIが受け付ける形の番号になる", () => {
  const id = recordId("group-1", "event", "notion:1");
  const { shape } = createEventRequestSchema.in;
  expect(shape.id.safeParse(id).success).toBe(true);
});

import { expect, test } from "vitest";
import { type GroupAccess, verifyGroupAccess } from "./group-access";

const memberships = {
  findMembership: async (userId: string, groupId: string) =>
    userId === "u1" && groupId === "g1" ? { memberId: "m1" } : undefined,
  findGroupId: async () => undefined,
};

test("所属していれば、確認した利用者とグループが入る", async () => {
  const access = await verifyGroupAccess(
    { memberships },
    { userId: "u1", groupId: "g1" },
  );

  expect(access).toEqual({ userId: "u1", groupId: "g1", memberId: "m1" });
});

test.each([
  ["u1", "g2"],
  ["u2", "g1"],
])("所属していなければnot_found: %s %s", async (userId, groupId) => {
  await expect(
    verifyGroupAccess({ memberships }, { userId, groupId }),
  ).rejects.toMatchObject({ name: "AppError", code: "not_found" });
});

// 型の確認（pnpm typecheck）で守る。印が外れると、下の行がエラーになる。
test("GroupAccessはほかの場所で作れない", () => {
  // @ts-expect-error 印がないので代入できない
  const forged: GroupAccess = { groupId: "g1", memberId: "m1", userId: "u1" };
  expect(forged).toBeDefined();
});

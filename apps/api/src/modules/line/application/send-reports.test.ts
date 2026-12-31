import { afterEach, expect, test, vi } from "vitest";
import { sendReports } from "./send-reports";

afterEach(() => {
  vi.restoreAllMocks();
});

test("合言葉を出した人がグループにいなければ送らず、ほかのグループには送る", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const link = (groupId: string, userId: string) => ({
    groupId,
    userId,
    lineGroupId: `line-${groupId}`,
    appUrl: "https://lifelog.example.com",
  });
  const pushWeekly = vi.fn(async () => {});
  const listMembers = vi.fn(async () => []);

  await sendReports(
    {
      lineLinks: {
        listConnected: async () => [link("g1", "left"), link("g2", "member")],
        find: vi.fn(),
        saveCode: vi.fn(),
        delete: vi.fn(),
        connect: vi.fn(),
        deleteByLineGroup: vi.fn(),
      },
      lineMessenger: { pushWeekly, pushDaily: vi.fn(), reply: vi.fn() },
      memberships: {
        findMembership: async (userId) =>
          userId === "member" ? { memberId: "m2" } : undefined,
        findGroupId: vi.fn(),
      },
      reportSource: {
        listMembers,
        listEntries: async () => [],
        listEvents: async () => [],
        listDueTodos: async () => [],
      },
      clock: { now: () => new Date("2027-01-10T12:00:00.000Z") },
    },
    "weekly",
  );

  expect(pushWeekly).toHaveBeenCalledTimes(1);
  expect(pushWeekly).toHaveBeenCalledWith(
    "line-g2",
    expect.anything(),
    "https://lifelog.example.com",
  );
  // 送らないグループの記録は、読みもしない。
  expect(listMembers).toHaveBeenCalledTimes(1);
});

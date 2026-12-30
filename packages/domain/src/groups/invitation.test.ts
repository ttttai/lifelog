import { describe, expect, test } from "vitest";
import {
  INVITATION_TTL_MS,
  invitationRefusal,
  invitationStatus,
} from "./invitation";

const now = new Date("2026-12-29T10:00:00.000Z");
const later = new Date(now.getTime() + 1);
const open = { expiresAt: later, usedAt: null, revokedAt: null };

test("期限は7日", () => {
  expect(INVITATION_TTL_MS).toBe(7 * 24 * 60 * 60 * 1000);
});

describe("invitationStatus", () => {
  test.each([
    ["期限の1ミリ秒前はvalid", open, "valid"],
    ["期限ちょうどはexpired", { ...open, expiresAt: now }, "expired"],
    [
      "使用済みで期限切れならused",
      { expiresAt: now, usedAt: now, revokedAt: null },
      "used",
    ],
    [
      "使用済みで無効ならused",
      { ...open, usedAt: now, revokedAt: now },
      "used",
    ],
    [
      "無効で期限切れならrevoked",
      { expiresAt: now, usedAt: null, revokedAt: now },
      "revoked",
    ],
  ])("%s", (_, invitation, expected) => {
    expect(invitationStatus(invitation, now)).toBe(expected);
  });
});

describe("invitationRefusal", () => {
  const who = { now, alreadyJoined: false, memberCount: 1 };

  test("有効で、入っていなくて、空きがあれば断らない", () => {
    expect(invitationRefusal(open, who)).toBeUndefined();
  });

  test("リンクの状態、所属、満員の順に理由を選ぶ", () => {
    const full = { now, alreadyJoined: true, memberCount: 2 };

    expect(invitationRefusal({ ...open, usedAt: now }, full)).toBe("used");
    expect(invitationRefusal(open, full)).toBe("already_in_group");
    expect(invitationRefusal(open, { ...full, alreadyJoined: false })).toBe(
      "group_full",
    );
  });
});

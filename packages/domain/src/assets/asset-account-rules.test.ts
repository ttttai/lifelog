import { expect, test } from "vitest";
import { checkAssetAccount } from "./asset-account-rules";

const draft = { name: "A銀行", kind: "bank", memberId: null } as const;

test("名前の前後の空白を除く", () => {
  expect(checkAssetAccount({ ...draft, name: "　A銀行 " })).toEqual({
    ok: true,
    value: draft,
  });
});

test.each([
  [" ", "empty"],
  ["あ".repeat(31), "too_long"],
])("名前「%s」は使えない", (name, reason) => {
  expect(checkAssetAccount({ ...draft, name })).toEqual({
    ok: false,
    errors: [{ path: "name", reason }],
  });
});

test("名前は30文字まで使える", () => {
  expect(checkAssetAccount({ ...draft, name: "あ".repeat(30) }).ok).toBe(true);
});

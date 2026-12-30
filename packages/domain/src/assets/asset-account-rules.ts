import { parseName } from "../text/parse-text";

/** 並べる順。グラフでは、下から積む順になる。 */
export const ASSET_KINDS = ["bank", "securities", "pension", "cash"] as const;

export type AssetKind = (typeof ASSET_KINDS)[number];

export const ASSET_ACCOUNT_NAME_MAX_LENGTH = 30;

export type AssetAccountDraft = {
  name: string;
  kind: AssetKind;
  /** nullは二人の口座。 */
  memberId: string | null;
};

export type AssetAccountProblem =
  | "empty"
  | "too_long"
  | "invalid_kind"
  // メンバーは、保存するときに確かめる。
  | "not_member";

export type AssetAccountError = {
  path: keyof AssetAccountDraft;
  reason: AssetAccountProblem;
};

export function checkAssetAccount(
  draft: AssetAccountDraft,
):
  | { ok: true; value: AssetAccountDraft }
  | { ok: false; errors: AssetAccountError[] } {
  const name = parseName(draft.name, ASSET_ACCOUNT_NAME_MAX_LENGTH);
  if (!name.ok) {
    return { ok: false, errors: [{ path: "name", reason: name.reason }] };
  }
  return { ok: true, value: { ...draft, name: name.value } };
}

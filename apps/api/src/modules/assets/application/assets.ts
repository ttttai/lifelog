import {
  type AssetAccount,
  type AssetAccountDraft,
  type AssetBalance,
  type AssetRecord,
  type AssetsResponse,
  assetAccountProblemMessage,
  parseYearMonth,
  type YearMonth,
} from "@lifelog/contract";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { AssetRepository } from "./asset-repository";

type Deps = { assets: AssetRepository };

const notMember = () =>
  new AppError("validation_failed", [
    {
      path: "memberId",
      message: assetAccountProblemMessage("memberId", "not_member"),
    },
  ]);

export const listAssets = (
  deps: Deps,
  access: GroupAccess,
): Promise<AssetsResponse> => deps.assets.list(access);

export async function createAssetAccount(
  deps: Deps,
  access: GroupAccess,
  draft: AssetAccountDraft,
): Promise<AssetAccount> {
  const account = await deps.assets.createAccount(access, draft);
  if (!account) throw notMember();
  return account;
}

export async function updateAssetAccount(
  deps: Deps,
  access: GroupAccess,
  accountId: string,
  draft: AssetAccountDraft,
): Promise<AssetAccount> {
  const updated = await deps.assets.updateAccount(access, accountId, draft);
  if (updated.result === "saved") return updated.account;
  throw updated.result === "not_member"
    ? notMember()
    : new AppError("not_found");
}

export async function deleteAssetAccount(
  deps: Deps,
  access: GroupAccess,
  accountId: string,
): Promise<void> {
  if (!(await deps.assets.deleteAccount(access, accountId))) {
    throw new AppError("not_found");
  }
}

// 画面で開けない月は、ないものとして扱う。
function knownMonth(value: string): YearMonth {
  const month = parseYearMonth(value);
  if (!month) throw new AppError("not_found");
  return month;
}

/** 月末の金額を保存する。同じ月を二人が続けて保存したら、後の金額が残る。 */
export async function saveAssetRecord(
  deps: Deps,
  access: GroupAccess,
  monthText: string,
  balances: AssetBalance[],
): Promise<AssetRecord> {
  const month = knownMonth(monthText);
  // 相手が口座を消していた。
  if (!(await deps.assets.saveRecord(access, month, balances))) {
    throw new AppError("version_conflict");
  }
  return { month, balances };
}

export const deleteAssetRecord = (
  deps: Deps,
  access: GroupAccess,
  monthText: string,
): Promise<void> => deps.assets.deleteRecord(access, knownMonth(monthText));

import type {
  AssetAccount,
  AssetAccountDraft,
  AssetBalance,
  AssetsResponse,
  YearMonth,
} from "@lifelog/contract";
import type { GroupAccess } from "../../../shared/application/group-access";

export interface AssetRepository {
  // 口座は種類と作った順、記録は月の順に返す。
  list(access: GroupAccess): Promise<AssetsResponse>;
  // 持ち主がメンバーでなければ、何も作らずにundefinedを返す。
  createAccount(
    access: GroupAccess,
    draft: AssetAccountDraft,
  ): Promise<AssetAccount | undefined>;
  updateAccount(
    access: GroupAccess,
    accountId: string,
    draft: AssetAccountDraft,
  ): Promise<
    | { result: "saved"; account: AssetAccount }
    | { result: "not_found" | "not_member" }
  >;
  // 月ごとの金額も消える。
  deleteAccount(access: GroupAccess, accountId: string): Promise<boolean>;
  // 渡した口座の金額だけを置き換える。グループにない口座があれば、何も保存せずにfalseを返す。
  saveRecord(
    access: GroupAccess,
    month: YearMonth,
    balances: AssetBalance[],
  ): Promise<boolean>;
  deleteRecord(access: GroupAccess, month: YearMonth): Promise<void>;
}

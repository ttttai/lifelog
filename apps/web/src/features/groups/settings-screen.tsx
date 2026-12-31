import type { Group } from "@lifelog/contract";
import type { ReactNode } from "react";
import { Screen } from "../../components/screen";
import { SettingRow } from "./setting-row";

// ログアウトとメールアドレスはauth、LINE通知はlineのものなので、app/から受け取る。
export function SettingsScreen({
  group,
  email,
  line,
  logout,
  notice,
}: {
  group: Group;
  email: string;
  line: ReactNode;
  logout: ReactNode;
  notice: ReactNode;
}) {
  const mine = group.members.find((member) => member.id === group.myMemberId);
  return (
    <Screen className="px-5 pt-3">
      <h1 className="text-[22px] font-bold">設定</h1>
      <h2 className="mt-7 text-xs font-bold text-sub">自分</h2>
      <SettingRow
        to="/settings/display-name"
        label="表示名"
        value={mine?.displayName}
      />
      <h2 className="mt-6 text-xs font-bold text-sub">グループ</h2>
      <SettingRow
        to="/settings/members"
        label="メンバーと招待"
        value={group.name}
        suffix={`・${group.members.length}人`}
      />
      {line}
      <h2 className="mt-6 text-xs font-bold text-sub">予定と家計簿</h2>
      <SettingRow
        to="/settings/categories"
        label="カテゴリ"
        value="予定、支出、収入"
      />
      <div className="mt-8 text-center">
        {logout}
        <p className="mt-1 text-xs text-sub wrap-anywhere">{email}</p>
      </div>
      {notice}
    </Screen>
  );
}

import { Navigate, Outlet } from "@tanstack/react-router";
import { ReloadErrorNotice } from "../components/load-error";
import { useMe } from "../features/auth/use-me";
import { DisplayNameScreen } from "../features/groups/display-name-screen";
import { GroupNameScreen } from "../features/groups/group-name-screen";
import { MembersScreen } from "../features/groups/members-screen";
import { SettingsScreen } from "../features/groups/settings-screen";
import { LineScreen } from "../features/line/line-screen";
import { LineSetting } from "./line-setting";
import { LogoutSection } from "./logout-section";
import { withGroup } from "./with-group";

// 設定の画面はグループが前提なので、所属がなければ最初の画面に移す。
export function SettingsLayout() {
  const me = useMe();
  if (!me.data) return null;
  if (!me.data.group) return <Navigate to="/" replace />;
  return <Outlet />;
}

export function Settings() {
  const me = useMe();
  const { data } = me;
  if (!data?.group) return null;
  return (
    <SettingsScreen
      group={data.group}
      email={data.user.email}
      line={<LineSetting group={data.group} />}
      logout={<LogoutSection />}
      notice={<ReloadErrorNotice queries={[me]} className="mt-auto" />}
    />
  );
}

export const DisplayName = withGroup(DisplayNameScreen);
export const Members = withGroup(function Members({ group }) {
  const me = useMe();
  return (
    <MembersScreen
      group={group}
      notice={<ReloadErrorNotice queries={[me]} className="mt-auto" />}
    />
  );
});
export const GroupName = withGroup(GroupNameScreen);
export const Line = withGroup(LineScreen);

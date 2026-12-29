import type { Group } from "@lifelog/contract";
import { Navigate, Outlet } from "@tanstack/react-router";
import type { ComponentType } from "react";
import { useMe } from "../features/auth/use-me";
import { DisplayNameScreen } from "../features/groups/display-name-screen";
import { GroupNameScreen } from "../features/groups/group-name-screen";
import { MembersScreen } from "../features/groups/members-screen";
import { SavedNoticeProvider } from "../features/groups/saved-notice";
import { SettingsScreen } from "../features/groups/settings-screen";
import { LogoutSection } from "./logout-section";

// 設定の画面はグループが前提なので、所属がなければ最初の画面に移す。
export function SettingsLayout() {
  const me = useMe();
  if (!me.data) return null;
  if (!me.data.group) return <Navigate to="/" replace />;
  return (
    <SavedNoticeProvider>
      <Outlet />
    </SavedNoticeProvider>
  );
}

// SettingsLayoutの内側なので、ここではいつもグループがある。
function withGroup(Screen: ComponentType<{ group: Group }>) {
  return function GroupRoute() {
    const group = useMe().data?.group;
    return group ? <Screen group={group} /> : null;
  };
}

export function Settings() {
  const { data } = useMe();
  if (!data?.group) return null;
  return (
    <SettingsScreen
      group={data.group}
      email={data.user.email}
      logout={<LogoutSection />}
    />
  );
}

export const DisplayName = withGroup(DisplayNameScreen);
export const Members = withGroup(MembersScreen);
export const GroupName = withGroup(GroupNameScreen);

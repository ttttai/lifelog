import type { Group } from "@lifelog/contract";
import { Navigate } from "@tanstack/react-router";
import type { ComponentType } from "react";
import { useMe } from "../features/auth/use-me";

/** グループが前提の画面。所属がなければ最初の画面に移す。 */
export function withGroup(Screen: ComponentType<{ group: Group }>) {
  return function GroupRoute() {
    const me = useMe();
    if (!me.data) return null;
    if (!me.data.group) return <Navigate to="/" replace />;
    return <Screen group={me.data.group} />;
  };
}

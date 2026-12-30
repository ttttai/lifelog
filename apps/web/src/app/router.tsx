import { parseYearMonth, type YearMonth } from "@lifelog/contract";
import {
  createRootRoute,
  createRoute,
  createRouter,
  retainSearchParams,
} from "@tanstack/react-router";
import { Loading } from "../components/loading";
import { InvitePartnerProvider } from "../features/groups/invite-partner";
import { InvitePartnerScreen } from "../features/groups/invite-partner-screen";
import { AppShell } from "./app-shell";
import { focusHeadingOnNavigation } from "./focus-heading";
import { Home } from "./home";
import { Invitation } from "./invitation-routes";
import { NotFound, RouteError } from "./route-fallbacks";
import {
  DisplayName,
  GroupName,
  Members,
  Settings,
  SettingsLayout,
} from "./settings-routes";

const rootRoute = createRootRoute({
  // 表示中の月は、どの画面に移っても引き継ぐ。正しくない値はないものとして扱う。
  validateSearch: (search): { month?: YearMonth } => ({
    month:
      typeof search.month === "string"
        ? parseYearMonth(search.month)
        : undefined,
  }),
  search: {
    middlewares: [retainSearchParams<{ month?: YearMonth }>(["month"])],
  },
  component: () => (
    <InvitePartnerProvider>
      <AppShell />
    </InvitePartnerProvider>
  ),
});
const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: Home,
});
const invitePartnerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/invite-partner",
  component: InvitePartnerScreen,
  staticData: { hideMenu: true },
});
const invitationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/invite/$token",
  component: Invitation,
});
const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/settings",
  component: SettingsLayout,
});
const settingsIndexRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: "/",
  component: Settings,
});
// 設定の下の画面は、スマホでは下のメニューを出さない。
const subPage = { hideBottomMenu: true };
const displayNameRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: "display-name",
  component: DisplayName,
  staticData: subPage,
});
const membersRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: "members",
  component: Members,
  staticData: subPage,
});
const groupNameRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: "group-name",
  component: GroupName,
  staticData: subPage,
});

export function createAppRouter() {
  const router = createRouter({
    routeTree: rootRoute.addChildren([
      homeRoute,
      invitePartnerRoute,
      invitationRoute,
      settingsRoute.addChildren([
        settingsIndexRoute,
        displayNameRoute,
        membersRoute,
        groupNameRoute,
      ]),
    ]),
    defaultNotFoundComponent: NotFound,
    defaultErrorComponent: RouteError,
    defaultPendingComponent: Loading,
  });
  focusHeadingOnNavigation(router);
  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
  interface StaticDataRouteOption {
    hideBottomMenu?: boolean;
    hideMenu?: boolean;
  }
}

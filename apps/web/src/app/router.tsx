import {
  createRootRoute,
  createRoute,
  createRouter,
  retainSearchParams,
} from "@tanstack/react-router";
import { Loading } from "../components/loading";
import { InvitePartnerProvider } from "../features/groups/invite-partner";
import { InvitePartnerScreen } from "../features/groups/invite-partner-screen";
import { AccountBook } from "./account-book-page";
import {
  validateAccountBookSearch,
  validateEditFixedCostSearch,
} from "./account-book-search";
import { AppShell } from "./app-shell";
import {
  AssetKindDetail,
  AssetRecordForm,
  Assets,
  EditAssetAccount,
} from "./asset-routes";
import { validateAssetSearch } from "./asset-search";
import { EditBudget } from "./budget-route";
import {
  type CalendarSearch,
  validateAddSearch,
  validateAddTransactionSearch,
  validateCalendarSearch,
  validateDaySearch,
} from "./calendar-search";
import { AddCategory, Categories, EditCategory } from "./category-routes";
import { validateCategorySearch } from "./category-search";
import { AddEvent, EditEvent, EventDetail } from "./event-routes";
import { AddFixedCost, EditFixedCost } from "./fixed-cost-routes";
import { focusHeadingOnNavigation } from "./focus-heading";
import { Home } from "./home";
import { Invitation } from "./invitation-routes";
import { NotFound, RouteError } from "./route-fallbacks";
import { Search } from "./search-page";
import { validateSearchParams } from "./search-params";
import {
  DisplayName,
  GroupName,
  Members,
  Settings,
  SettingsLayout,
} from "./settings-routes";
import { Statistics, validateStatisticsSearch } from "./statistics-route";
import { AddTodo, EditTodo } from "./todo-routes";
import { validateTodoSearch } from "./todo-search";
import { Todos } from "./todos-page";
import { AddTransaction, EditTransaction } from "./transaction-routes";

const rootRoute = createRootRoute({
  // 表示中の月、メンバー、内容は、どの画面に移っても引き継ぐ。
  validateSearch: validateCalendarSearch,
  search: {
    middlewares: [
      retainSearchParams<CalendarSearch>(["month", "member", "view"]),
    ],
  },
  component: () => (
    <InvitePartnerProvider>
      <AppShell />
    </InvitePartnerProvider>
  ),
});
// 開く前の画面に戻る画面は、スマホでは下のメニューを出さない。
const subPage = { hideBottomMenu: true };
const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  // 追加のほかの画面には引き継がない。
  validateSearch: validateDaySearch,
  component: Home,
});
const addEventRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/events/new",
  validateSearch: validateAddSearch,
  component: AddEvent,
  staticData: subPage,
});
const eventRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/events/$eventId",
  component: EventDetail,
  staticData: subPage,
});
const editEventRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/events/$eventId/edit",
  component: EditEvent,
  staticData: subPage,
});
const todosRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/todos",
  validateSearch: validateTodoSearch,
  component: Todos,
});
const addTodoRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/todos/new",
  validateSearch: validateAddSearch,
  component: AddTodo,
  staticData: subPage,
});
const editTodoRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/todos/$todoId/edit",
  component: EditTodo,
  staticData: subPage,
});
const accountBookRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/account-book",
  validateSearch: validateAccountBookSearch,
  component: AccountBook,
});
const searchRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/search",
  validateSearch: validateSearchParams,
  component: Search,
  staticData: subPage,
});
const addTransactionRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/transactions/new",
  validateSearch: validateAddTransactionSearch,
  component: AddTransaction,
  staticData: subPage,
});
const editTransactionRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/transactions/$transactionId/edit",
  component: EditTransaction,
  staticData: subPage,
});
const addFixedCostRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/fixed-costs/new",
  component: AddFixedCost,
  staticData: subPage,
});
const editFixedCostRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/fixed-costs/$fixedCostId/edit",
  validateSearch: validateEditFixedCostSearch,
  component: EditFixedCost,
  staticData: subPage,
});
const editBudgetRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/budgets/$month",
  component: EditBudget,
  staticData: subPage,
});
const assetsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/assets",
  validateSearch: validateAssetSearch,
  component: Assets,
  staticData: subPage,
});
const assetKindRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/assets/kinds/$kind",
  validateSearch: validateAssetSearch,
  component: AssetKindDetail,
  staticData: subPage,
});
const assetRecordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/assets/records/$month",
  component: AssetRecordForm,
  staticData: subPage,
});
const editAssetAccountRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/assets/accounts/$accountId",
  component: EditAssetAccount,
  staticData: subPage,
});
const statisticsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/statistics",
  validateSearch: validateStatisticsSearch,
  component: Statistics,
  staticData: subPage,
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
const categoriesRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: "categories",
  validateSearch: validateCategorySearch,
  component: Categories,
  staticData: subPage,
});
const addCategoryRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: "categories/new",
  validateSearch: validateCategorySearch,
  component: AddCategory,
  staticData: subPage,
});
const editCategoryRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: "categories/$categoryId",
  validateSearch: validateCategorySearch,
  component: EditCategory,
  staticData: subPage,
});

export function createAppRouter() {
  const router = createRouter({
    routeTree: rootRoute.addChildren([
      homeRoute,
      addEventRoute,
      eventRoute,
      editEventRoute,
      todosRoute,
      addTodoRoute,
      editTodoRoute,
      accountBookRoute,
      searchRoute,
      addTransactionRoute,
      editTransactionRoute,
      addFixedCostRoute,
      editFixedCostRoute,
      editBudgetRoute,
      assetsRoute,
      assetKindRoute,
      assetRecordRoute,
      editAssetAccountRoute,
      statisticsRoute,
      invitePartnerRoute,
      invitationRoute,
      settingsRoute.addChildren([
        settingsIndexRoute,
        displayNameRoute,
        membersRoute,
        groupNameRoute,
        categoriesRoute,
        addCategoryRoute,
        editCategoryRoute,
      ]),
    ]),
    // 編集などから戻ったときに、同じ位置から続けて見られるようにする。
    scrollRestoration: true,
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

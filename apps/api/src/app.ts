import { Hono } from "hono";
import type { BudgetRepository } from "./modules/account-book/application/budget-repository";
import type { FixedCostRepository } from "./modules/account-book/application/fixed-cost-repository";
import type { TransactionRepository } from "./modules/account-book/application/transaction-repository";
import { accountBookRoutes } from "./modules/account-book/presentation/account-book-routes";
import { budgetRoutes } from "./modules/account-book/presentation/budget-routes";
import { fixedCostRoutes } from "./modules/account-book/presentation/fixed-cost-routes";
import type { AssetRepository } from "./modules/assets/application/asset-repository";
import { assetRoutes } from "./modules/assets/presentation/asset-routes";
import {
  identifyUser,
  type UserRepository,
} from "./modules/auth/application/identify-user";
import type { VerifyAccess } from "./modules/auth/presentation/access-login";
import { localLoginRoutes } from "./modules/auth/presentation/local-login-routes";
import { meRoutes } from "./modules/auth/presentation/me-routes";
import {
  type LoginEnv,
  requireLogin,
} from "./modules/auth/presentation/require-login";
import type { CategoryRepository } from "./modules/categories/application/category-repository";
import { categoryRoutes } from "./modules/categories/presentation/category-routes";
import type { EventRepository } from "./modules/events/application/event-repository";
import { eventRoutes } from "./modules/events/presentation/event-routes";
import type { GroupRepository } from "./modules/groups/application/group-repository";
import { findMyGroup } from "./modules/groups/application/groups";
import type {
  InvitationRepository,
  InvitationTokens,
} from "./modules/groups/application/invitation-repository";
import { groupRoutes } from "./modules/groups/presentation/group-routes";
import {
  groupInvitationRoutes,
  invitationRoutes,
} from "./modules/groups/presentation/invitation-routes";
import type { DatabasePing } from "./modules/health/application/check-health";
import { healthRoutes } from "./modules/health/presentation/routes";
import type {
  LineCodes,
  LineLinkRepository,
} from "./modules/line/application/line-link-repository";
import type { LineMessenger } from "./modules/line/application/line-messenger";
import type { VerifyLineSignature } from "./modules/line/application/verify-line-signature";
import { lineRoutes } from "./modules/line/presentation/line-routes";
import { lineWebhookRoutes } from "./modules/line/presentation/webhook-routes";
import type { TodoRepository } from "./modules/todos/application/todo-repository";
import { todoRoutes } from "./modules/todos/presentation/todo-routes";
import { createReportSource } from "./report-source";
import type { Clock } from "./shared/application/clock";
import type { MembershipLookup } from "./shared/application/group-access";
import {
  errorResponse,
  handleError,
} from "./shared/presentation/error-response";
import { requireGroupAccess } from "./shared/presentation/require-group-access";
import { requireUser } from "./shared/presentation/require-user";

export function createApp(deps: {
  database: DatabasePing;
  users: UserRepository;
  memberships: MembershipLookup;
  groups: GroupRepository;
  invitations: InvitationRepository;
  invitationTokens: InvitationTokens;
  events: EventRepository;
  todos: TodoRepository;
  categories: CategoryRepository;
  transactions: TransactionRepository;
  fixedCosts: FixedCostRepository;
  budgets: BudgetRepository;
  assets: AssetRepository;
  lineLinks: LineLinkRepository;
  lineCodes: LineCodes;
  // LINEの設定がなければundefined。
  lineMessenger?: LineMessenger;
  verifyLineSignature: VerifyLineSignature;
  clock: Clock;
  localLoginEnabled: boolean;
  verifyAccess: VerifyAccess;
}) {
  const signedIn = requireUser((c) =>
    identifyUser(deps.users, c.var.loginEmail),
  );
  const findGroup = (userId: string) => findMyGroup(deps, userId);
  return (
    new Hono<LoginEnv>()
      // 端末に保存すると、ログインの期限が切れた後も古い内容が出る。
      // 断る応答にも付くように、ほかより先にかける。
      .use("/api/*", async (c, next) => {
        await next();
        c.header("Cache-Control", "no-store");
      })
      // LINEはログインできない。代わりに署名を確かめるので、ログインの確認より先に置く。
      .route("/api/line/webhook", lineWebhookRoutes(deps))
      // 下のすべてのAPIにかける。知らないパスも、ログインしていなければ断る。
      .use("/api/*", requireLogin(deps))
      // グループ配下の確認はここだけでかける。下に足すルートも必ず通る。
      .use("/api/groups/*", signedIn)
      .use("/api/groups/:groupId/*", requireGroupAccess(deps))
      .route("/api/health", healthRoutes(deps))
      .route("/api/local-login", localLoginRoutes(deps))
      .route("/api/me", meRoutes({ requireUser: signedIn, findGroup }))
      .route("/api/groups", groupRoutes(deps))
      .route("/api/groups", groupInvitationRoutes(deps))
      .route("/api/groups", eventRoutes(deps))
      .route("/api/groups", todoRoutes(deps))
      .route("/api/groups", categoryRoutes(deps))
      .route("/api/groups", accountBookRoutes(deps))
      .route("/api/groups", fixedCostRoutes(deps))
      .route("/api/groups", budgetRoutes(deps))
      .route("/api/groups", assetRoutes(deps))
      .route(
        "/api/groups",
        lineRoutes({ ...deps, reportSource: createReportSource(deps) }),
      )
      .route(
        "/api/invitations",
        invitationRoutes({ ...deps, requireUser: signedIn }),
      )
      .onError(handleError)
      .notFound((c) => errorResponse(c, "not_found"))
  );
}

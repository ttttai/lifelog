import { hourInJapan } from "@lifelog/domain";
import { createApp } from "./app";
import { createD1BudgetRepository } from "./modules/account-book/infrastructure/d1-budget-repository";
import { createD1FixedCostRepository } from "./modules/account-book/infrastructure/d1-fixed-cost-repository";
import { createD1TransactionRepository } from "./modules/account-book/infrastructure/d1-transaction-repository";
import { createD1AssetRepository } from "./modules/assets/infrastructure/d1-asset-repository";
import { createD1UserRepository } from "./modules/auth/infrastructure/d1-user-repository";
import {
  type AccessConfig,
  createAccessVerifier,
  type VerifyAccess,
} from "./modules/auth/presentation/access-login";
import { createD1CategoryRepository } from "./modules/categories/infrastructure/d1-category-repository";
import { createD1EventRepository } from "./modules/events/infrastructure/d1-event-repository";
import { createD1GroupRepository } from "./modules/groups/infrastructure/d1-group-repository";
import { createD1InvitationRepository } from "./modules/groups/infrastructure/d1-invitation-repository";
import { invitationTokens } from "./modules/groups/infrastructure/invitation-token";
import { createD1DatabasePing } from "./modules/health/infrastructure/d1-database-ping";
import { sendReport } from "./modules/line/application/send-report";
import { createLineMessenger } from "./modules/line/infrastructure/line-messenger";
import { createD1TodoRepository } from "./modules/todos/infrastructure/d1-todo-repository";
import { createReportSource } from "./report-source";
import { createD1MembershipLookup } from "./shared/infrastructure/d1-group-access";
import { randomIdGenerator } from "./shared/infrastructure/random-id-generator";
import { systemClock } from "./shared/infrastructure/system-clock";

// LOCAL_LOGINは公開する設定に残さないためにwrangler.jsoncに書かず、
// devとpreviewのスクリプトで渡す。
// ほかは公開した環境のシークレット。どれも、あるとは限らない。
// APP_URLから下は、LINEへの通知に使う。
type AppEnv = Env & {
  LOCAL_LOGIN?: string;
  ACCESS_TEAM_NAME?: string;
  ACCESS_AUD?: string;
  APP_URL?: string;
  LIFELOG_GROUP_ID?: string;
  LINE_CHANNEL_ACCESS_TOKEN?: string;
  LINE_GROUP_ID?: string;
};

// 日本時間の21時に動いたら毎週の通知、ほかは毎朝の通知。
const WEEKLY_REPORT_HOUR = 21;

// 公開鍵を毎回取りに行かないように、Workerが動いている間は使い回す。
// 設定は公開し直すまで変わらないので、作り直すのはテストで変えたときだけ。
let access: { config: AccessConfig; verify: VerifyAccess } | undefined;

function accessVerifier(config: AccessConfig): VerifyAccess {
  if (
    access?.config.teamName !== config.teamName ||
    access?.config.aud !== config.aud ||
    access === undefined
  ) {
    access = { config, verify: createAccessVerifier(config) };
  }
  return access.verify;
}

const createDeps = (env: AppEnv) => ({
  database: createD1DatabasePing(env.DB),
  users: createD1UserRepository(env.DB, {
    clock: systemClock,
    ids: randomIdGenerator,
  }),
  memberships: createD1MembershipLookup(env.DB),
  groups: createD1GroupRepository(env.DB, {
    clock: systemClock,
    ids: randomIdGenerator,
  }),
  invitations: createD1InvitationRepository(env.DB, {
    ids: randomIdGenerator,
  }),
  invitationTokens,
  events: createD1EventRepository(env.DB),
  todos: createD1TodoRepository(env.DB, { clock: systemClock }),
  categories: createD1CategoryRepository(env.DB, {
    clock: systemClock,
    ids: randomIdGenerator,
  }),
  transactions: createD1TransactionRepository(env.DB, {
    clock: systemClock,
  }),
  fixedCosts: createD1FixedCostRepository(env.DB, {
    ids: randomIdGenerator,
  }),
  budgets: createD1BudgetRepository(env.DB),
  assets: createD1AssetRepository(env.DB, {
    clock: systemClock,
    ids: randomIdGenerator,
  }),
  clock: systemClock,
});

export default {
  fetch(request, env, ctx) {
    const app = createApp({
      ...createDeps(env),
      localLoginEnabled: env.LOCAL_LOGIN === "enabled",
      verifyAccess: accessVerifier({
        teamName: env.ACCESS_TEAM_NAME,
        aud: env.ACCESS_AUD,
      }),
    });
    return app.fetch(request, env, ctx);
  },
  // LINEへの通知。時刻はwrangler.jsoncのtriggersで決める。
  async scheduled(controller, env) {
    const {
      APP_URL: appUrl,
      LIFELOG_GROUP_ID: groupId,
      LINE_CHANNEL_ACCESS_TOKEN: accessToken,
      LINE_GROUP_ID: lineGroupId,
    } = env;
    // 登録するまでは、何も送らない。
    if (!appUrl || !groupId || !accessToken || !lineGroupId) return;
    const deps = createDeps(env);
    const hour = hourInJapan(new Date(controller.scheduledTime));
    try {
      await sendReport(
        {
          ...deps,
          lineMessenger: createLineMessenger({
            accessToken,
            lineGroupId,
            appUrl,
          }),
          reportSource: createReportSource(deps),
        },
        hour === WEEKLY_REPORT_HOUR ? "weekly" : "daily",
        groupId,
      );
    } catch (error) {
      console.error("LINEへの通知に失敗しました", error);
    }
  },
} satisfies ExportedHandler<AppEnv>;

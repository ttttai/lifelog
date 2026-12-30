import { createApp } from "./app";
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
import { createD1TodoRepository } from "./modules/todos/infrastructure/d1-todo-repository";
import { createD1MembershipLookup } from "./shared/infrastructure/d1-group-access";
import { randomIdGenerator } from "./shared/infrastructure/random-id-generator";
import { systemClock } from "./shared/infrastructure/system-clock";

// LOCAL_LOGINは公開する設定に残さないためにwrangler.jsoncに書かず、
// devとpreviewのスクリプトで渡す。
// ACCESS_*は公開した環境のシークレット。どれも、あるとは限らない。
type AppEnv = Env & {
  LOCAL_LOGIN?: string;
  ACCESS_TEAM_NAME?: string;
  ACCESS_AUD?: string;
};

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

export default {
  fetch(request, env, ctx) {
    const app = createApp({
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
      assets: createD1AssetRepository(env.DB, {
        clock: systemClock,
        ids: randomIdGenerator,
      }),
      clock: systemClock,
      localLoginEnabled: env.LOCAL_LOGIN === "enabled",
      verifyAccess: accessVerifier({
        teamName: env.ACCESS_TEAM_NAME,
        aud: env.ACCESS_AUD,
      }),
    });
    return app.fetch(request, env, ctx);
  },
} satisfies ExportedHandler<AppEnv>;

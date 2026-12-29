import { createApp } from "./app";
import { createD1UserRepository } from "./modules/auth/infrastructure/d1-user-repository";
import { createD1DatabasePing } from "./modules/health/infrastructure/d1-database-ping";
import { randomIdGenerator } from "./shared/infrastructure/random-id-generator";
import { systemClock } from "./shared/infrastructure/system-clock";

// LOCAL_LOGINは公開する設定に残さないためにwrangler.jsoncに書かず、
// devとpreviewのスクリプトで渡す。
type LocalEnv = Env & { LOCAL_LOGIN?: string };

export default {
  fetch(request, env, ctx) {
    const app = createApp({
      database: createD1DatabasePing(env.DB),
      users: createD1UserRepository(env.DB, {
        clock: systemClock,
        ids: randomIdGenerator,
      }),
      localLoginEnabled: env.LOCAL_LOGIN === "enabled",
    });
    return app.fetch(request, env, ctx);
  },
} satisfies ExportedHandler<LocalEnv>;

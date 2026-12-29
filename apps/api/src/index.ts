import { createApp } from "./app";
import { createD1DatabasePing } from "./modules/health/infrastructure/d1-database-ping";

export default {
  fetch(request, env, ctx) {
    const app = createApp({ database: createD1DatabasePing(env.DB) });
    return app.fetch(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;

import { env } from "cloudflare:workers";

/** startで始まる文を含む書き込みの直前に、ほかの操作を割り込ませる。 */
export const interruptBefore = (start: string, run: () => unknown) => {
  let armed = false;
  return new Proxy(env.DB, {
    get(target, key) {
      if (key === "prepare") {
        return (sql: string) => {
          if (sql.startsWith(start)) armed = true;
          return target.prepare(sql);
        };
      }
      if (key === "batch") {
        return async (statements: D1PreparedStatement[]) => {
          if (armed) {
            armed = false;
            await run();
          }
          return target.batch(statements);
        };
      }
      const value = Reflect.get(target, key);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
};

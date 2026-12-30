import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { Clock } from "../../../shared/application/clock";
import type { IdGenerator } from "../../../shared/application/id-generator";
import { withDbErrorLog } from "../../../shared/infrastructure/log-db-error";
import { users } from "../../../shared/infrastructure/schema";
import type { UserRepository } from "../application/identify-user";

const FAILED = "利用者の読み書きに失敗しました";

export function createD1UserRepository(
  db: D1Database,
  deps: { clock: Clock; ids: IdGenerator },
): UserRepository {
  const orm = drizzle(db);
  return {
    async findOrCreateByEmail(address) {
      // どの呼び出し元でも同じ利用者になるように、ここで小文字にそろえる。
      const email = address.toLowerCase();
      const find = () =>
        orm
          .select({ id: users.id, email: users.email })
          .from(users)
          .where(eq(users.email, email))
          .get();
      return withDbErrorLog(FAILED, async () => {
        // リクエストのたびに呼ばれるので、登録済みなら書き込まない。
        const known = await find();
        if (known) return known;
        // 同時に呼ばれても1件になるように、重複は無視して読み直す。
        await orm
          .insert(users)
          .values({
            id: deps.ids.next(),
            email,
            createdAt: deps.clock.now().toISOString(),
          })
          .onConflictDoNothing({ target: users.email });
        const user = await find();
        if (!user) throw new Error("追加した利用者が見つかりません");
        return user;
      });
    },
  };
}

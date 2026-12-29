import { DrizzleQueryError, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { Clock } from "../../../shared/application/clock";
import type { IdGenerator } from "../../../shared/application/id-generator";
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
      try {
        // 同時に呼ばれても1件になるように、追加してから読む。
        await orm
          .insert(users)
          .values({
            id: deps.ids.next(),
            email,
            createdAt: deps.clock.now().toISOString(),
          })
          .onConflictDoNothing({ target: users.email });
        const user = await orm
          .select({ id: users.id, email: users.email })
          .from(users)
          .where(eq(users.email, email))
          .get();
        if (!user) throw new Error("追加した利用者が見つかりません");
        return user;
      } catch (error) {
        // DrizzleQueryErrorは渡した値（メールアドレス）を持つので、原因だけを残す。
        console.error(
          FAILED,
          error instanceof DrizzleQueryError ? error.cause : error,
        );
        throw new Error(FAILED);
      }
    },
  };
}

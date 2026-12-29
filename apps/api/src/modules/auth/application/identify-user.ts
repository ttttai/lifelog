import type { CurrentUser } from "../../../shared/application/current-user";
import { findLocalLoginUser } from "./local-login";

export interface UserRepository {
  findOrCreateByEmail(email: string): Promise<CurrentUser>;
}

// 仮ログインの候補にないメールアドレスは、利用者とみなさない。
export async function identifyUser(
  users: UserRepository,
  email: string | undefined,
): Promise<CurrentUser | undefined> {
  const allowed = email === undefined ? undefined : findLocalLoginUser(email);
  return allowed && users.findOrCreateByEmail(allowed.email);
}

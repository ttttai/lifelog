import type { CurrentUser } from "../../../shared/application/current-user";

export interface UserRepository {
  findOrCreateByEmail(email: string): Promise<CurrentUser>;
}

// 使ってよい人かは、呼ぶ前に確かめる（公開した環境ではAccess、ローカルでは仮ログインの候補）。
export async function identifyUser(
  users: UserRepository,
  email: string | undefined,
): Promise<CurrentUser | undefined> {
  return email === undefined
    ? undefined
    : users.findOrCreateByEmail(email.toLowerCase());
}

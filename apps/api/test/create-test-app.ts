import { createApp } from "../src/app";

// DBや利用者に関係しないテスト用の組み立て。
export function createTestApp(ping: () => Promise<void> = async () => {}) {
  return createApp({
    database: { ping },
    users: {
      findOrCreateByEmail: async () => {
        throw new Error("使わない");
      },
    },
    localLoginEnabled: false,
  });
}

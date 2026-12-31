import { createApp } from "../src/app";

type Deps = Parameters<typeof createApp>[0];

const unused = async (): Promise<never> => {
  throw new Error("使わない");
};

// DBに関係しないテスト用の組み立て。使う依存だけを差し替える。
export function createTestApp(overrides: Partial<Deps> = {}) {
  return createApp({
    database: { ping: async () => {} },
    users: { findOrCreateByEmail: unused },
    memberships: { findMembership: unused, findGroupId: unused },
    groups: {
      create: unused,
      find: unused,
      renameMember: unused,
      rename: unused,
    },
    invitations: { replace: unused, find: unused, join: unused },
    invitationTokens: { issue: unused, hash: unused },
    events: {
      list: unused,
      search: unused,
      find: unused,
      create: unused,
      isIdTaken: unused,
      update: unused,
      delete: unused,
      findInvalidReferences: unused,
    },
    todos: {
      listOpen: unused,
      listCompleted: unused,
      listDue: unused,
      search: unused,
      listByEvent: unused,
      find: unused,
      create: unused,
      isIdTaken: unused,
      update: unused,
      setCompleted: unused,
      delete: unused,
      findMissingReferences: unused,
    },
    categories: {
      list: unused,
      find: unused,
      create: unused,
      update: unused,
      setHidden: unused,
      reorder: unused,
      countUsesByCategory: unused,
      countUses: unused,
      delete: unused,
    },
    transactions: {
      list: unused,
      search: unused,
      find: unused,
      listMemberIds: unused,
      create: unused,
      isIdTaken: unused,
      update: unused,
      delete: unused,
      findInvalidReferences: unused,
    },
    fixedCosts: {
      list: unused,
      find: unused,
      create: unused,
      isIdTaken: unused,
      update: unused,
      setEndMonth: unused,
      delete: unused,
    },
    budgets: { list: unused, save: unused },
    assets: {
      list: unused,
      createAccount: unused,
      updateAccount: unused,
      deleteAccount: unused,
      saveRecord: unused,
      deleteRecord: unused,
    },
    lineLinks: {
      find: unused,
      saveCode: unused,
      delete: unused,
      connect: unused,
      deleteByLineGroup: unused,
      listConnected: unused,
    },
    lineCodes: { issue: unused, hash: unused },
    verifyLineSignature: async () => false,
    clock: { now: () => new Date() },
    localLoginEnabled: false,
    verifyAccess: async () => "user1@example.com",
    ...overrides,
  });
}

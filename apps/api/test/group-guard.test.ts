import { expect, test, vi } from "vitest";
import { createTestApp } from "./create-test-app";

// この下は、引数の名前にかかわらずすべて対象にする。一覧の/api/groupsだけが外れる。
const GROUP_PATH = "/api/groups/";

// 所属の確認を通らないルートがあれば失敗する。ルートを足すと自動で対象になる。
test("グループ配下のすべてのルートは、所属していなければ404", async () => {
  const findMembership = vi.fn(async () => undefined);
  const app = createTestApp({
    users: {
      findOrCreateByEmail: async (email) => ({ id: "outsider", email }),
    },
    memberships: {
      findMembership,
      findGroupId: async () => undefined,
      findFirstUserId: async () => undefined,
    },
    localLoginEnabled: true,
  });
  // 1つのルートでも、ハンドラの数だけ並ぶので重複を除く。
  const routes = new Map(
    app.routes
      .filter(
        (r) =>
          r.path.startsWith(GROUP_PATH) &&
          r.path !== GROUP_PATH &&
          // useでかけたミドルウェアは除く。
          !(r.method === "ALL" && r.path.endsWith("/*")),
      )
      .map((r) => [`${r.method} ${r.path}`, r]),
  );
  expect(routes.size).toBeGreaterThan(0);

  for (const { method, path } of routes.values()) {
    const res = await app.request(
      `http://localhost${path.replace(/:\w+|\*/g, "x")}`,
      {
        method: method === "ALL" ? "GET" : method,
        headers: { Cookie: "lifelog_local_user=user1%40example.com" },
      },
    );
    expect(res.status, `${method} ${path}`).toBe(404);
    expect(await res.json()).toEqual({ error: { code: "not_found" } });
  }
  expect(findMembership).toHaveBeenCalledTimes(routes.size);
});

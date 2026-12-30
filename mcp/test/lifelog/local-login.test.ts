import { expect, test } from "vitest";
import { localLogin } from "../../src/lifelog/local-login";
import { fakeLifelog } from "../fake-api";

const response = () =>
  new Response("{}", {
    headers: {
      "Set-Cookie": "lifelog_local_user=user1; Path=/api; HttpOnly",
    },
  });

test("開発用のログインを1回だけ行い、Cookieを付ける", async () => {
  const fake = fakeLifelog({ "POST /api/local-login": response });
  const login = localLogin(
    new URL("http://localhost:5173"),
    "user1@example.com",
    fake.fetch,
  );

  expect(await login.headers()).toEqual({ Cookie: "lifelog_local_user=user1" });
  await login.headers();
  expect(fake.sent).toEqual([
    {
      method: "POST",
      path: "/api/local-login",
      body: { email: "user1@example.com" },
    },
  ]);
});

test("localhostのほかでは使えない", () => {
  expect(() =>
    localLogin(
      new URL("https://lifelog.test"),
      "user1@example.com",
      fakeLifelog().fetch,
    ),
  ).toThrow("localhost");
});

import { expect, test, vi } from "vitest";
import { accessLogin } from "../../src/lifelog/access-login";
import { LoginRequired, Unreachable } from "../../src/lifelog/errors";

const url = new URL("https://lifelog.test");
const TOKEN = "aaa.bbb-1.ccc_2";

test("保存済みの証明を、前後の空白を除いてヘッダーに付ける", async () => {
  const run = vi.fn(async () => ({
    ok: true,
    stdout: `${TOKEN}\n`,
    stderr: "",
  }));
  const startLogin = vi.fn(async () => {});
  const login = accessLogin(url, run, startLogin);

  expect(await login.headers()).toEqual({ "cf-access-token": TOKEN });
  expect(run).toHaveBeenCalledWith([
    "access",
    "token",
    "--app=https://lifelog.test",
  ]);
  expect(startLogin).not.toHaveBeenCalled();
});

test.each([
  { ok: false, stdout: "", stderr: "" },
  { ok: true, stdout: "", stderr: "" },
  { ok: true, stdout: "Unable to find token", stderr: "" },
])("証明がなければ、ログインを始めて待たずに知らせる: %o", async (result) => {
  let finish = () => {};
  const startLogin = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const login = accessLogin(url, async () => result, startLogin);

  await expect(login.headers()).rejects.toThrow(LoginRequired);
  // ブラウザのタブをいくつも開かない。
  await expect(login.headers()).rejects.toThrow(LoginRequired);
  expect(startLogin).toHaveBeenCalledTimes(1);
  expect(startLogin).toHaveBeenCalledWith([
    "access",
    "login",
    "--quiet",
    "--auto-close",
    "https://lifelog.test",
  ]);

  finish();
  await vi.waitFor(async () => {
    await expect(login.headers()).rejects.toThrow(LoginRequired);
    expect(startLogin).toHaveBeenCalledTimes(2);
  });
});

test("つながらないときは、ログインを始めない", async () => {
  const startLogin = vi.fn(async () => {});
  const login = accessLogin(
    url,
    async () => ({
      ok: false,
      stdout: "",
      stderr: 'failed to get app info: Head "https://lifelog.test": timeout',
    }),
    startLogin,
  );

  await expect(login.headers()).rejects.toThrow(Unreachable);
  expect(startLogin).not.toHaveBeenCalled();
});

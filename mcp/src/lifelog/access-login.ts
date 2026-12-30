import { LoginRequired, Unreachable } from "./errors";

/** APIのリクエストに付けるヘッダーを用意する。 */
export type Login = { headers(): Promise<Record<string, string>> };

export type RunCommand = (
  args: string[],
) => Promise<{ ok: boolean; stdout: string; stderr: string }>;

const TOKEN = /^[\w-]+\.[\w-]+\.[\w-]+$/;

/** cloudflaredが保存した証明を使う。証明の保存と期限の管理は、cloudflaredに任せる。 */
export function accessLogin(
  url: URL,
  run: RunCommand,
  /** ログインが終わるか、やめたときに終わる。 */
  startLogin: (args: string[]) => Promise<void>,
): Login {
  let loggingIn = false;
  return {
    async headers() {
      const { ok, stdout, stderr } = await run([
        "access",
        "token",
        `--app=${url.origin}`,
      ]);
      const token = stdout.trim();
      if (ok && TOKEN.test(token)) return { "cf-access-token": token };
      if (stderr.includes("failed to get app info")) throw new Unreachable();

      // ログインを待つと、AIの側で時間切れになる。始めるだけにして、頼み直してもらう。
      if (!loggingIn) {
        loggingIn = true;
        const done = () => {
          loggingIn = false;
        };
        startLogin([
          "access",
          "login",
          "--quiet",
          "--auto-close",
          url.origin,
        ]).then(done, done);
      }
      throw new LoginRequired();
    },
  };
}

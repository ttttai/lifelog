// @vitest-environment node
import { expect, test } from "vitest";
import config from "../vite.config";

// Hostを書き換えると、LANからのアクセスもAPIにはlocalhostに見えて、仮ログインを使えてしまう。
test("開発用のproxyはHostを書き換えない", () => {
  expect(config.server?.proxy?.["/api"]).toMatchObject({
    target: "http://localhost:8787",
    changeOrigin: false,
  });
});

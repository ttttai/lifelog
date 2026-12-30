/// <reference types="@cloudflare/vitest-plugin/types" />
/// <reference types="vite/client" />

declare namespace Cloudflare {
  // vitest.config.tsで渡す仮の値。
  interface Env {
    ACCOUNT_ID: string;
    D1_EXPORT_TOKEN: string;
  }
}

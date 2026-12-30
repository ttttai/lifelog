import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      // 仮ログインはHostで手元からのアクセスかを判断するので、書き換えない。
      // 文字列で指定するとchangeOriginがtrueになる。
      "/api": { target: "http://localhost:8787", changeOrigin: false },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
    // 色のトークンをテストで読む。既定では、CSSの中身は空になる。
    css: { include: /index\.css/ },
  },
});

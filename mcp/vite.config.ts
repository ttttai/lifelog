import { defineConfig } from "vitest/config";

// 依存もすべて含めて、1つのファイルにする。リポジトリの外に置いて動かすため。
export default defineConfig({
  build: {
    ssr: "src/main.ts",
    target: "node22",
    rolldownOptions: {
      output: { entryFileNames: "server.mjs", codeSplitting: false },
    },
  },
  ssr: { noExternal: true },
});

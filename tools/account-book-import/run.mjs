// Nodeだけでは、@lifelog/domainの拡張子のないimportを読めないので、Viteで読み込む。
import { runnerImport } from "vite";

const { module } = await runnerImport(
  new URL("./src/main.ts", import.meta.url).pathname,
  { configFile: false, logLevel: "error" },
);
process.exitCode = module.main(process.argv.slice(2), process.env);

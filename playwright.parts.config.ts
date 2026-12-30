import type { Project } from "@playwright/test";
import config from "./playwright.config";

// CIは、E2Eテストをこの分け方で別々のジョブに分け、同時に動かす。DBもジョブごとに別になる。
// かかる時間がそろうように分ける。どこにも書いていないものは、othersで動かす。
const PARTS: Record<string, string[]> = {
  phone: ["mobile"],
  pc: ["desktop"],
  webkit: ["webkit"],
  acceptance: ["mobile-acceptance", "desktop-acceptance", "webkit-acceptance"],
};

const part = process.env.E2E_PART ?? "";
if (part !== "others" && !PARTS[part])
  throw new Error(`E2E_PARTの値が正しくありません: ${part}`);

const elsewhere = Object.values(PARTS).flat();
const isIn = (name = "") =>
  part === "others" ? !elsewhere.includes(name) : PARTS[part]?.includes(name);
const projects: Project[] = (config.projects ?? [])
  .filter(({ name }) => isIn(name))
  // 順番の決まりは、同じジョブの中だけで守る。
  .map((project) => ({
    ...project,
    dependencies: project.dependencies?.filter(isIn),
  }));

export default {
  ...config,
  // 空のままにすると、すべてのテストが動いてしまう。
  projects: projects.length > 0 ? projects : [{ testIgnore: "**" }],
};

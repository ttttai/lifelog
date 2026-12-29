import type { MeResponse } from "@lifelog/contract";

// 利用者が入っているグループ。実装はgroupsの機能にあり、組み立てる側が渡す。
export type FindGroup = (userId: string) => Promise<MeResponse["group"]>;

import {
  type CategoryKind,
  categoriesResponseSchema,
  todayInJapan,
} from "@lifelog/contract";
import type { McpServer } from "@modelcontextprotocol/server";
import type { Api } from "../lifelog/api";
import { ApiError } from "../lifelog/errors";
import { runTool } from "./tool-result";

export function registerOverviewTools(server: McpServer, api: Api): void {
  server.registerTool(
    "get_overview",
    {
      title: "LifeLogの概要を見る",
      description:
        "今日の日付（日本時間）、グループのメンバー、予定・支出・収入のカテゴリを、番号と名前で返す。ほかの道具のmemberIdとcategoryIdには、ここで返す番号を使う。hiddenがtrueのカテゴリは、新しい記録には使えない。",
      annotations: { readOnlyHint: true },
    },
    () => runTool(() => getOverview(api)),
  );
}

async function getOverview(api: Api) {
  const { group } = await api.me();
  if (!group) throw new ApiError("no_group");

  const categoriesOf = async (kind: CategoryKind) => {
    const { categories } = await api.get(
      await api.groupPath(`categories?kind=${kind}`),
      categoriesResponseSchema,
    );
    return categories.map(({ id, name, hidden }) => ({ id, name, hidden }));
  };
  const [event, expense, income] = await Promise.all([
    categoriesOf("event"),
    categoriesOf("expense"),
    categoriesOf("income"),
  ]);
  return {
    today: todayInJapan(new Date()),
    groupName: group.name,
    myMemberId: group.myMemberId,
    members: group.members.map(({ id, displayName }) => ({
      id,
      name: displayName,
    })),
    categories: { event, expense, income },
  };
}

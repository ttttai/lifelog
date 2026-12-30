import {
  addMonths,
  changeFixedCostRequestSchema,
  changesRevisions,
  createFixedCostRequestSchema,
  effectiveMonthProblem,
  endFixedCostRequestSchema,
  type FixedCost,
  fixedCostProblemMessage,
  fixedCostSchema,
  fixedCostsResponseSchema,
  parseYearMonth,
  revisionAt,
  revisionOf,
  todayInJapan,
  toYearMonth,
} from "@lifelog/contract";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Api } from "../lifelog/api";
import { ApiError } from "../lifelog/errors";
import { addRecords } from "../records/add-records";
import { needsConfirmation } from "../records/confirmation";
import { deleteRecords } from "../records/delete-records";
import { mergeDraft } from "../records/update-record";
import {
  adding,
  confirmedField,
  deleting,
  recordIdField,
  sourceIdField,
  splitField,
  updating,
} from "./record-input";
import { runTool } from "./tool-result";

const monthField = (description: string) =>
  z.string().describe(`${description}（YYYY-MM）`);

const contentFields = {
  name: z.string().describe("固定費の名前"),
  amount: z.number().describe("毎月の金額（円）"),
  categoryId: z.string().describe("get_overviewの支出のカテゴリの番号"),
  split: splitField,
  dayOfMonth: z
    .number()
    .describe("毎月の日付（1〜31）。その日がない月は、月末になる"),
};

const addInput = z.strictObject({
  sourceId: sourceIdField,
  ...contentFields,
  startMonth: monthField("始まる月"),
});
const changeInput = z
  .strictObject(contentFields)
  .partial()
  .extend({
    id: recordIdField,
    effectiveMonth: monthField("内容を変える最初の月"),
    confirmed: confirmedField,
  });
const endInput = z.strictObject({
  id: recordIdField,
  endMonth: monthField("最後の月。nullは終わりなしに戻す").nullable(),
  confirmed: confirmedField,
});
const deleteInput = z.strictObject({
  id: recordIdField,
  confirmed: confirmedField,
});

export function registerFixedCostTools(server: McpServer, api: Api): void {
  server.registerTool(
    "list_fixed_costs",
    {
      title: "固定費の設定を見る",
      description:
        "毎月の固定費の設定を、終わったものも含めて返す。revisionsは、effectiveMonthの月から先の内容。endMonthがnullなら終わりなし。",
      annotations: { readOnlyHint: true },
    },
    () => runTool(async () => ({ fixedCosts: await listFixedCosts(api) })),
  );
  server.registerTool(
    "add_fixed_cost",
    {
      title: "固定費を追加する",
      description:
        "毎月の固定費を1件追加する。startMonthが過去なら、過去の月の家計簿にも入る。",
      inputSchema: addInput,
      annotations: adding,
    },
    (input) =>
      runTool(() =>
        addRecords({
          api,
          kind: "fixed_cost",
          path: "fixed-costs",
          items: [input],
          toRequest: (item) => item,
          schema: createFixedCostRequestSchema,
          // APIには、固定費を1件だけ読むパスがない。
          exists: async (id) =>
            (await listFixedCosts(api)).some((cost) => cost.id === id),
        }),
      ),
  );
  server.registerTool(
    "change_fixed_cost",
    {
      title: "固定費の内容を変える",
      description:
        "effectiveMonthの月から先の内容を変える。省いた項目は、その月の内容のままになる。過去の月の記録が変わるときと、後の月に登録した変更が消えるときは、1回目は何も変えずに内容を返す。名前は、すべての月で変わる。",
      inputSchema: changeInput,
      annotations: updating,
    },
    (input) => runTool(() => changeFixedCost(api, input)),
  );
  server.registerTool(
    "end_fixed_cost",
    {
      title: "固定費が終わる月を決める",
      description:
        "最後の月を決める。それまでの月の記録は残る。過去の月の記録が変わるときは、1回目は何も変えずに内容を返す。",
      inputSchema: endInput,
      annotations: updating,
    },
    (input) => runTool(() => endFixedCost(api, input)),
  );
  server.registerTool(
    "delete_fixed_cost",
    {
      title: "固定費を削除する",
      description:
        "固定費を、過去の月の分も含めて削除する。元に戻せない。これから先だけを止めるときは、end_fixed_costを使う。1回目は何も消さずに内容を返す。",
      inputSchema: deleteInput,
      annotations: deleting,
    },
    ({ id, confirmed }) =>
      runTool(() =>
        deleteRecords({
          api,
          path: "fixed-costs",
          ids: [id],
          confirmed,
          warning:
            "過去の月の分もすべて消えます。これから先だけを止めるなら end_fixed_cost を使います。",
          describe: () => findFixedCost(api, id),
        }),
      ),
  );
}

async function listFixedCosts(api: Api): Promise<FixedCost[]> {
  const path = await api.groupPath("fixed-costs");
  return (await api.get(path, fixedCostsResponseSchema)).fixedCosts;
}

async function findFixedCost(api: Api, id: string): Promise<FixedCost> {
  const cost = (await listFixedCosts(api)).find((cost) => cost.id === id);
  if (!cost) throw new ApiError("not_found");
  return cost;
}

async function changeFixedCost(
  api: Api,
  { id, effectiveMonth, confirmed, ...changes }: z.infer<typeof changeInput>,
) {
  const cost = await findFixedCost(api, id);
  const reason = parseYearMonth(effectiveMonth)
    ? effectiveMonthProblem(cost, effectiveMonth)
    : "invalid_month";
  const revision = revisionAt(cost, effectiveMonth);
  if (reason || !revision) {
    const path = "effectiveMonth";
    throw new ApiError("validation_failed", [
      {
        path,
        message: fixedCostProblemMessage(path, reason ?? "before_start"),
      },
    ]);
  }
  const { amount, category, split, dayOfMonth } = revision;
  const request = changeFixedCostRequestSchema.parse({
    ...mergeDraft(
      { name: cost.name, amount, categoryId: category.id, split, dayOfMonth },
      changes,
    ),
    effectiveMonth,
    version: cost.version,
  });

  if (!confirmed) {
    const warning = await changeWarning(api, cost, request);
    if (warning) {
      return needsConfirmation([{ current: cost, change: request }], warning);
    }
  }
  return api.send(
    "PUT",
    await api.groupPath(`fixed-costs/${encodeURIComponent(id)}`),
    request,
    fixedCostSchema,
  );
}

/** ほかの月の記録まで変わるときの説明。 */
async function changeWarning(
  api: Api,
  cost: FixedCost,
  request: z.output<typeof changeFixedCostRequestSchema>,
): Promise<string> {
  const { effectiveMonth } = request;
  const { group } = await api.me();
  const next = revisionOf(
    request,
    effectiveMonth,
    group?.members.map((member) => member.id) ?? [],
  );
  const revisions = cost.revisions.map(({ split, ...revision }) => ({
    ...revision,
    splitMethod: split.method,
  }));
  // 名前だけの変更では、どの月の内容も変わらない。
  if (next && !changesRevisions({ ...cost, revisions }, next)) return "";

  const lost = cost.revisions
    .map((revision) => revision.effectiveMonth)
    .filter((month) => month > effectiveMonth);
  return [
    effectiveMonth < thisMonth() ? "過去の月の記録も変わります。" : "",
    lost.length > 0 ? `${lost.join("、")}からの変更は消えます。` : "",
  ].join("");
}

async function endFixedCost(
  api: Api,
  { id, endMonth, confirmed }: z.infer<typeof endInput>,
) {
  const cost = await findFixedCost(api, id);
  const request = endFixedCostRequestSchema.parse({
    endMonth,
    version: cost.version,
  });
  // 今の終わりと新しい終わりのうち、早い方の次の月から記録が変わる。
  const changesPast =
    endMonth !== cost.endMonth &&
    [endMonth, cost.endMonth].some(
      (month) => month !== null && addMonths(month, 1) < thisMonth(),
    );
  if (changesPast && !confirmed) {
    return needsConfirmation(
      [{ current: cost, endMonth }],
      "過去の月の記録が、消えるか増えます。",
    );
  }
  return api.send(
    "PUT",
    await api.groupPath(`fixed-costs/${encodeURIComponent(id)}/end`),
    request,
    fixedCostSchema,
  );
}

const thisMonth = () => toYearMonth(todayInJapan(new Date()));

import {
  accountBookResponseSchema,
  createTransactionRequestSchema,
  type Transaction,
  transactionSchema,
  updateTransactionRequestSchema,
} from "@lifelog/contract";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Api } from "../lifelog/api";
import { addRecords } from "../records/add-records";
import { deleteRecords } from "../records/delete-records";
import { updateRecord } from "../records/update-record";
import { dateField, dateRangeInput, dateRangeQuery } from "./date-range";
import {
  adding,
  deleteInput,
  deleting,
  manyOf,
  recordIdField,
  sourceIdField,
  splitField,
  updating,
} from "./record-input";
import { runTool } from "./tool-result";

const requiredFields = {
  amount: z.number().describe("金額（円）"),
  date: dateField("日付"),
  categoryId: z.string().describe("get_overviewの、支出か収入のカテゴリの番号"),
};
const optionalFields = {
  note: z.string().nullable().describe("メモ"),
  split: splitField,
  memberId: z
    .string()
    .describe("収入を受け取った人。get_overviewのメンバーの番号"),
};

/** 使われない項目を渡されたら、無視せずに知らせる。 */
const unusedField = (
  kind: Transaction["kind"],
  { split, memberId }: { split?: unknown; memberId?: unknown },
) => {
  if (kind === "expense" && memberId !== undefined) {
    return {
      path: "memberId",
      message:
        "memberIdは収入だけに使います。支出を負担する人は、splitで指定してください",
    };
  }
  if (kind === "income" && split !== undefined) {
    return {
      path: "split",
      message:
        "splitは支出だけに使います。収入を受け取った人は、memberIdで指定してください",
    };
  }
};

const addInput = z.strictObject({
  transactions: manyOf(
    z
      .strictObject({ sourceId: sourceIdField, ...optionalFields })
      .partial()
      .extend({
        kind: z
          .enum(["expense", "income"])
          .describe("expenseは支出、incomeは収入"),
        ...requiredFields,
      })
      .superRefine((item, context) => {
        const error = unusedField(item.kind, item);
        if (!error) return;
        const { path, message } = error;
        context.addIssue({ code: "custom", path: [path], message });
      }),
  ),
});
const updateInput = z
  .strictObject({ ...requiredFields, ...optionalFields })
  .partial()
  .extend({ id: recordIdField });

export function registerTransactionTools(server: McpServer, api: Api): void {
  server.registerTool(
    "list_account_book",
    {
      title: "家計簿を見る",
      description:
        "期間内の支出、収入、固定費を返す。金額は円。source.typeがtransactionなら支出か収入、fixedCostなら固定費から出したもの。sharesは支出のメンバーごとの負担額。",
      inputSchema: dateRangeInput,
      annotations: { readOnlyHint: true },
    },
    (range) =>
      runTool(async () => {
        const query = dateRangeQuery(range);
        return api.get(
          await api.groupPath(`account-book?${query}`),
          accountBookResponseSchema,
        );
      }),
  );
  server.registerTool(
    "add_transactions",
    {
      title: "支出と収入を追加する",
      description:
        "支出と収入を100件まで追加する。支出にはsplit、収入にはmemberIdが要る。毎月同じ支出は、add_fixed_costで固定費にする。",
      inputSchema: addInput,
      annotations: adding,
    },
    ({ transactions }) =>
      runTool(() =>
        addRecords({
          api,
          kind: "transaction",
          path: "transactions",
          items: transactions,
          toRequest: (transaction) => ({ note: null, ...transaction }),
          schema: createTransactionRequestSchema,
        }),
      ),
  );
  server.registerTool(
    "update_transaction",
    {
      title: "支出か収入を変える",
      description:
        "指定した項目だけを変える。省いた項目は今のままになる。splitのmethodがcustomの支出は、amountを変えるときにsplitも渡す。支出と収入は入れ替えられない。",
      inputSchema: updateInput,
      annotations: updating,
    },
    ({ id, ...changes }) =>
      runTool(() =>
        updateRecord({
          api,
          path: `transactions/${encodeURIComponent(id)}`,
          changes,
          saved: transactionSchema,
          request: updateTransactionRequestSchema,
          problem: ({ kind }) => unusedField(kind, changes),
        }),
      ),
  );
  server.registerTool(
    "delete_transactions",
    {
      title: "支出と収入を削除する",
      description:
        "支出と収入を100件まで削除する。元に戻せない。固定費から出したものは消せない。1回目は何も消さずに内容を返す。",
      inputSchema: deleteInput,
      annotations: deleting,
    },
    ({ ids, confirmed }) =>
      runTool(() =>
        deleteRecords({ api, path: "transactions", ids, confirmed }),
      ),
  );
}

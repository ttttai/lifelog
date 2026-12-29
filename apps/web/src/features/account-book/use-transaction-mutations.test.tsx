import type { Transaction, TransactionDraft } from "@lifelog/contract";
import { act, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { json, offline, sampleIncome, stubApi } from "../../test-api";
import { renderWithSession } from "../../test-render";
import { rangesKey } from "./transaction-queries";
import {
  useCreateTransaction,
  useDeleteTransaction,
  useUpdateTransaction,
} from "./use-transaction-mutations";

const PATH = "/api/groups/g1/transactions";
const pay: Transaction = sampleIncome({ id: "pay" });
const draft: TransactionDraft = {
  kind: "income",
  amount: pay.amount,
  date: pay.date,
  categoryId: pay.categoryId,
  memberId: pay.memberId,
  note: null,
};

function Probe() {
  const create = useCreateTransaction("g1");
  const update = useUpdateTransaction("g1", "pay");
  const remove = useDeleteTransaction("g1", "pay");
  return (
    <>
      <button
        type="button"
        onClick={() => create.mutate({ ...draft, id: "pay" })}
      >
        追加
      </button>
      <button
        type="button"
        onClick={() => update.mutate({ ...draft, version: 1 })}
      >
        編集
      </button>
      <button type="button" onClick={() => remove.mutate()}>
        削除
      </button>
    </>
  );
}

const saved = () => json(pay);
const deleted = () => new Response(null, { status: 204 });

// 失敗と伝わっても、サーバーでは済んでいることがある。
test.each([
  ["追加", "でき", saved],
  ["編集", "でき", saved],
  ["削除", "でき", deleted],
  ["追加", "できなかっ", offline],
  ["編集", "できなかっ", offline],
  ["削除", "できなかっ", offline],
])(
  "%s%sたら、そのグループの読み込み済みの期間をすべて読み直す",
  async (action, _, answer) => {
    stubApi({
      [`POST ${PATH}`]: answer,
      [`PUT ${PATH}/pay`]: answer,
      [`DELETE ${PATH}/pay`]: answer,
    });
    const { current } = renderWithSession(<Probe />);
    const january = [...rangesKey("g1"), "2027-01-01", "2027-01-31"];
    const february = [...rangesKey("g1"), "2027-02-01", "2027-02-28"];
    const other = [...rangesKey("g2"), "2027-01-01", "2027-01-31"];
    for (const key of [january, february, other]) {
      current.client?.setQueryData(key, { entries: [] });
    }

    await act(async () => screen.getByRole("button", { name: action }).click());

    await expect
      .poll(() =>
        [january, february, other].map(
          (key) => current.client?.getQueryState(key)?.isInvalidated,
        ),
      )
      .toEqual([true, true, false]);
  },
);

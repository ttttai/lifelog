import type { Group } from "@lifelog/contract";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { SegmentedControl } from "../components/ui/segmented-control";
import type { AddDraft } from "../lib/add-draft";
import { useSession } from "../lib/session";

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** 追加の画面に、最初に入れておくもの。履歴は端末に残るので、入力したものは入れない。 */
    addDraft?: Partial<Pick<AddDraft, "memberId" | "transactionDate">>;
    /** 切り替える前に入力したものの、セッションのaddDraftsでのキー。 */
    draftKey?: string;
    /** 切り替えて開いた。フォーカスを、見出しではなく切り替えに置く。 */
    switchedKind?: true;
  }
}

const KINDS = [
  { value: "event", label: "予定", to: "/events/new" },
  { value: "todo", label: "Todo", to: "/todos/new" },
  { value: "expense", label: "支出", to: "/transactions/new" },
  { value: "income", label: "収入", to: "/transactions/new" },
] as const;

type Props = {
  kind: (typeof KINDS)[number]["value"];
  /** 今の種類にある入力だけ。 */
  draft: Partial<AddDraft>;
  saving: boolean;
};

/** 追加するものの切り替え。戻るボタンで切り替えをたどらないように、履歴は置き換える。 */
export function AddKindSwitch({ kind, draft, saving }: Props) {
  const navigate = useNavigate();
  const { addDrafts } = useSession();
  const draftKey = useLocation({ select: ({ state }) => state.draftKey });
  const switched = useLocation({ select: ({ state }) => state.switchedKind });
  // 押した切り替えは画面ごと作り直されるので、最初に描いたときに一度だけ移す。
  const [focusChecked] = useState(() => (element: HTMLElement | null) => {
    if (!switched) return;
    element
      ?.querySelector<HTMLElement>("input:checked")
      ?.focus({ preventScroll: true });
  });

  return (
    <div ref={focusChecked} className="-mx-1 pt-2 pb-2.5">
      <SegmentedControl
        label="追加するもの"
        options={KINDS}
        value={kind}
        readOnly={saving}
        onChange={(value) => {
          const to = KINDS.find((each) => each.value === value)?.to;
          // 保存している間に移ると、保存できたかどうかがわからなくなる。
          if (saving || !to) return;
          // 前のセッションの履歴に残るキーと、重ならないようにする。randomUUIDは、
          // httpで開いた手元の画面では使えない。
          const nextKey = Math.random().toString(36).slice(2);
          // 切り替えた先にはない項目も、戻したときのために残す。
          addDrafts.set(nextKey, {
            ...addDrafts.get(draftKey ?? ""),
            ...draft,
          });
          navigate({
            to,
            search: (current) => ({
              ...current,
              // 支出と収入は、同じ画面のパラメータで分ける。
              kind:
                value === "expense" || value === "income" ? value : undefined,
            }),
            state: ({ addDraft }) => ({
              addDraft,
              draftKey: nextKey,
              switchedKind: true,
            }),
            replace: true,
          });
        }}
      />
    </div>
  );
}

/** 最初に入れておくもの。引き継いだものがなければ、カレンダーで選んでいるメンバーにする。 */
export function useAddDraft(group: Group, member?: string): AddDraft {
  const { addDrafts } = useSession();
  const { addDraft, draftKey } = useLocation({ select: ({ state }) => state });
  const {
    title = "",
    memberId = member,
    category = null,
    transaction,
    transactionDate,
  } = { ...addDraft, ...addDrafts.get(draftKey ?? "") };
  return {
    title,
    category,
    transaction,
    transactionDate,
    // 知らないメンバーは、カレンダーと同じく全体として扱う。
    memberId: group.members.find(({ id }) => id === memberId)?.id ?? null,
  };
}

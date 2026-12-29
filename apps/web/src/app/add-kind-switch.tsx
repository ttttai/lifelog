import type { Group } from "@lifelog/contract";
import {
  type HistoryState,
  useLocation,
  useNavigate,
} from "@tanstack/react-router";
import { useState } from "react";
import { SegmentedControl } from "../components/ui/segmented-control";
import type { AddDraft } from "../lib/add-draft";

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** 追加の画面に、最初に入れておくもの。authorIdは、入れた人のメンバーのid。 */
    addDraft?: Partial<AddDraft> & { authorId: string };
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

// 履歴は別の人がログインしても残るので、自分が入れたものだけを使う。
const ownDraft = ({ addDraft }: HistoryState, { myMemberId }: Group) =>
  addDraft?.authorId === myMemberId ? addDraft : undefined;

type Props = {
  group: Group;
  kind: (typeof KINDS)[number]["value"];
  /** 今の種類にある入力だけ。 */
  draft: Partial<AddDraft>;
  saving: boolean;
};

/** 追加するものの切り替え。戻るボタンで切り替えをたどらないように、履歴は置き換える。 */
export function AddKindSwitch({ group, kind, draft, saving }: Props) {
  const navigate = useNavigate();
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
          navigate({
            to,
            search: (current) => ({
              ...current,
              // 支出と収入は、同じ画面のパラメータで分ける。
              kind:
                value === "expense" || value === "income" ? value : undefined,
            }),
            state: (state) => ({
              // 切り替えた先にはない項目も、戻したときのために残す。
              addDraft: {
                ...ownDraft(state, group),
                ...draft,
                authorId: group.myMemberId,
              },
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
  const {
    title = "",
    memberId = member,
    category = null,
    transaction,
    transactionDate,
  } = useLocation({ select: ({ state }) => ownDraft(state, group) }) ?? {};
  return {
    title,
    category,
    transaction,
    transactionDate,
    // 知らないメンバーは、カレンダーと同じく全体として扱う。
    memberId: group.members.find(({ id }) => id === memberId)?.id ?? null,
  };
}

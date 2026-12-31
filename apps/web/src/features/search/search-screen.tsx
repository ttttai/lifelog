import type { LocalDate } from "@lifelog/contract";
import { BackButton } from "../../components/item-placeholders";
import { LoadErrorNotice } from "../../components/load-error";
import { NoticeStack } from "../../components/saved-notice";
import { SegmentedControl } from "../../components/ui/segmented-control";
import { focusHeading } from "../../lib/focus-heading";
import { retryWithFocus } from "../../lib/retry-with-focus";
import { RecentList } from "./recent-list";
import { useRecentSearches } from "./recent-searches";
import { SearchBox } from "./search-box";
import type { SearchItem } from "./search-item";
import { type RenderLink, SearchResults } from "./search-results";
import { useSearchText } from "./use-search-text";

/** 探す種類。省略するとすべて。 */
export type SearchTarget = "event" | "todo" | "account-book";

const TARGETS = ["event", "todo", "account-book"] as const;
const targetLabels = {
  all: "すべて",
  event: "予定",
  todo: "Todo",
  "account-book": "家計簿",
};

type Props = {
  myMemberId: string;
  today: LocalDate;
  /** 探している言葉。空なら、まだ探していない。 */
  text: string;
  target?: SearchTarget;
  /** 見つかったもの。読み終わっていない種類は省略する。 */
  found: Partial<Record<SearchTarget, SearchItem[]>>;
  /** 出しているのが、前の言葉で見つかったもの。 */
  isStale: boolean;
  /** 出す件数。 */
  count: number;
  /** 読み込めなかったときに渡す。 */
  failure?: {
    retrying: boolean;
    onRetry: () => Promise<{ isError: boolean }>;
  };
  onTextChange: (text: string) => void;
  onTargetChange: (target: SearchTarget | undefined) => void;
  onShowMore: () => void;
  onBack: () => void;
  renderLink: RenderLink;
};

export function SearchScreen({
  myMemberId,
  today,
  text,
  target,
  found,
  isStale,
  count,
  failure,
  onTextChange,
  onTargetChange,
  onShowMore,
  onBack,
  renderLink,
}: Props) {
  const typed = useSearchText(text, onTextChange);
  const recent = useRecentSearches(myMemberId);
  const isSearching = text !== "";
  const itemsOf = (targets: readonly SearchTarget[]) => {
    const loaded = targets.flatMap((each) => found[each] ?? []);
    return {
      loaded,
      isComplete: targets.every((each) => found[each] !== undefined),
    };
  };
  const labelOf = (value: keyof typeof targetLabels) => {
    const { loaded, isComplete } = itemsOf(value === "all" ? TARGETS : [value]);
    return isSearching && isComplete
      ? `${targetLabels[value]} ${loaded.length}`
      : targetLabels[value];
  };
  const { loaded: items, isComplete } = itemsOf(target ? [target] : TARGETS);
  const isEmpty = isSearching && isComplete && !isStale && items.length === 0;
  const isLoading = isSearching && !isEmpty && items.length === 0 && !failure;

  const search = (next: string) => {
    const searched = typed.search(next);
    if (searched !== "") recent.remember(searched);
  };

  return (
    <main
      ref={typed.cancelOnLeave}
      className="mx-auto flex min-h-[calc(100dvh-var(--bottom-menu,0px))] w-full flex-col px-4 pt-[env(safe-area-inset-top)] pb-[calc(24px+env(safe-area-inset-bottom))] md:max-w-[768px] md:px-6 md:pt-3"
    >
      <h1 className="sr-only">検索</h1>
      <div className="flex h-14 shrink-0 items-center">
        <div className="-mr-4 md:hidden">
          <BackButton onBack={onBack} />
        </div>
        <SearchBox
          value={typed.text}
          onChange={typed.change}
          onSubmit={() => search(typed.text)}
          onClear={() => typed.search("")}
        />
      </div>
      <div className="flex shrink-0 flex-col gap-2 pt-1 pb-4 md:flex-row">
        <SegmentedControl
          label="探す種類"
          options={(["all", ...TARGETS] as const).map((value) => ({
            value,
            label: labelOf(value),
          }))}
          value={target ?? "all"}
          onChange={(value) =>
            onTargetChange(value === "all" ? undefined : value)
          }
          className="md:w-[400px]"
        />
      </div>
      {isSearching ? (
        <SearchResults
          items={items}
          today={today}
          count={count}
          onShowMore={onShowMore}
          // 開いた結果の言葉を、次に探すときのために残す。
          onOpen={() => recent.remember(text)}
          renderLink={renderLink}
        />
      ) : (
        <RecentList
          words={recent.words}
          onSelect={search}
          onClear={recent.clear}
        />
      )}
      {/* 変わったことを読み上げるために、文がないときも置いておく。 */}
      <div role="status" className="text-center">
        {isEmpty ? (
          <p className="pt-[18dvh] font-bold wrap-anywhere">
            「{text}」は見つかりませんでした
          </p>
        ) : isLoading ? (
          <p className="pt-10 text-sm text-sub">読み込み中…</p>
        ) : (
          isSearching &&
          isComplete && (
            <p className="sr-only">{items.length}件見つかりました</p>
          )
        )}
      </div>
      <NoticeStack className="sticky bottom-[calc(12px+max(var(--bottom-menu,0px),env(safe-area-inset-bottom)))] z-10 mt-auto shrink-0">
        {failure && (
          <LoadErrorNotice
            retrying={failure.retrying}
            onRetry={() => retryWithFocus(failure.onRetry, focusHeading)}
          />
        )}
      </NoticeStack>
    </main>
  );
}

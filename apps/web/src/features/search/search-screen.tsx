import type { Group, LocalDate } from "@lifelog/contract";
import { BackButton } from "../../components/item-placeholders";
import { LoadErrorNotice } from "../../components/load-error";
import { NoticeStack } from "../../components/saved-notice";
import { Button } from "../../components/ui/button";
import { SegmentedControl } from "../../components/ui/segmented-control";
import { focusHeading } from "../../lib/focus-heading";
import { retryWithFocus } from "../../lib/retry-with-focus";
import { FilterBar } from "./filter-bar";
import { type CategoryGroup, RANGE_REVERSED } from "./filter-options";
import { RecentList } from "./recent-list";
import { useRecentSearches } from "./recent-searches";
import { SearchBox } from "./search-box";
import {
  filtersFor,
  foundFor,
  hasFilters,
  isRangeReversed,
  type SearchFilters,
  type SearchTarget,
  TARGETS,
} from "./search-filters";
import type { SearchItem } from "./search-item";
import { type RenderLink, SearchResults } from "./search-results";
import { SearchTotals } from "./search-totals";
import { useSearchText } from "./use-search-text";

const targetLabels = {
  all: "すべて",
  event: "予定",
  todo: "Todo",
  "account-book": "家計簿",
};

type Props = {
  group: Group;
  today: LocalDate;
  /** 探している言葉。空なら、言葉では絞らない。 */
  text: string;
  target?: SearchTarget;
  /** すべての種類の条件。 */
  filters: SearchFilters;
  categories: CategoryGroup[];
  categoriesFailure?: { retrying: boolean; onRetry: () => void };
  /** 種類ごとに見つかったもの。探していないか、読み終わっていない種類は省略する。 */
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
  onFiltersChange: (changed: SearchFilters) => void;
  onFiltersClear: () => void;
  onShowMore: () => void;
  onBack: () => void;
  renderLink: RenderLink;
};

export function SearchScreen({
  group,
  today,
  text,
  target,
  filters: allFilters,
  categories,
  categoriesFailure,
  found,
  isStale,
  count,
  failure,
  onTextChange,
  onTargetChange,
  onFiltersChange,
  onFiltersClear,
  onShowMore,
  onBack,
  renderLink,
}: Props) {
  const typed = useSearchText(text, onTextChange);
  const recent = useRecentSearches(group.myMemberId);
  const filters = filtersFor(target, allFilters);
  const isFiltered = hasFilters(filters);
  const isReversed = isRangeReversed(filters);
  const isSearching = text !== "" || isFiltered;
  const labelOf = (value: keyof typeof targetLabels) => {
    const each = value === "all" ? undefined : value;
    const count =
      isReversed || (text === "" && !hasFilters(filtersFor(each, allFilters)))
        ? undefined
        : foundFor(each, found, allFilters)?.length;
    return count === undefined
      ? targetLabels[value]
      : `${targetLabels[value]} ${count}`;
  };
  const complete =
    isSearching && !isReversed
      ? foundFor(target, found, allFilters)
      : undefined;
  // 一部を読めなくても、読めたものは出す。
  const items =
    complete ??
    foundFor(
      target,
      { event: [], todo: [], "account-book": [], ...found },
      allFilters,
    ) ??
    [];
  const isEmpty = complete?.length === 0 && !isStale;
  const isLoading =
    isSearching && !isReversed && !isEmpty && items.length === 0 && !failure;

  const search = (next: string) => {
    const searched = typed.search(next);
    if (searched !== "") recent.remember(searched);
  };

  // 押したボタンは消えるので、フォーカスを移す。
  const clearFilters = () => {
    focusHeading();
    onFiltersClear();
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
      <div className="flex shrink-0 flex-col gap-2.5 pt-1 pb-4 md:flex-row md:gap-3">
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
          switchBelow
          className="md:w-[340px]"
        />
        <FilterBar
          group={group}
          today={today}
          target={target}
          filters={filters}
          // 見つからないときは、結果の場所に出す。
          showsClear={isFiltered && !isEmpty}
          categories={categories}
          categoriesFailure={categoriesFailure}
          count={complete?.length}
          onChange={onFiltersChange}
          onClear={clearFilters}
        />
      </div>
      {target === "account-book" && complete && complete.length > 0 && (
        <SearchTotals items={complete} />
      )}
      {isSearching ? (
        <SearchResults
          items={items}
          today={today}
          count={count}
          onShowMore={onShowMore}
          // 開いた結果の言葉を、次に探すときのために残す。
          onOpen={() => {
            if (text !== "") recent.remember(text);
          }}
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
        {isReversed ? (
          <p className="pt-10 text-sm text-sub">{RANGE_REVERSED}</p>
        ) : isEmpty ? (
          <div className="flex flex-col items-center gap-2 pt-[18dvh]">
            <p className="font-bold wrap-anywhere">
              {text === ""
                ? "条件に合うものは見つかりませんでした"
                : `「${text}」は見つかりませんでした`}
            </p>
            {isFiltered && (
              <>
                <p className="text-[13px] text-sub">
                  絞り込みの条件を消すと、見つかるかもしれません。
                </p>
                <Button
                  variant="secondary"
                  onClick={clearFilters}
                  className="mt-3 w-auto px-9 text-sm"
                >
                  条件を消す
                </Button>
              </>
            )}
          </div>
        ) : isLoading ? (
          <p className="pt-10 text-sm text-sub">読み込み中…</p>
        ) : (
          complete && (
            <p className="sr-only">{complete.length}件見つかりました</p>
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

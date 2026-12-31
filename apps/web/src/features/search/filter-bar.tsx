import type { Group, LocalDate } from "@lifelog/contract";
import { Popover } from "radix-ui";
import { type ReactNode, useRef, useState } from "react";
import { Button } from "../../components/ui/button";
import { Sheet } from "../../components/ui/sheet";
import { cn } from "../../lib/cn";
import { ownerName } from "../../lib/member-owner";
import {
  type CategoryGroup,
  CategoryOptions,
  MemberOptions,
  PeriodOptions,
  periodName,
} from "./filter-options";
import {
  rangeLabel,
  type SearchFilters,
  type SearchTarget,
} from "./search-filters";

/** 768px以上では、シートの代わりに、ボタンの下の一覧を出す。 */
const isWide = () => window.matchMedia("(min-width: 48rem)").matches;

/** 条件をすべて外した値。 */
export const NO_FILTERS = {
  member: undefined,
  eventCategories: undefined,
  entryCategories: undefined,
  period: undefined,
  from: undefined,
  to: undefined,
} satisfies SearchFilters;

type Props = {
  group: Group;
  today: LocalDate;
  target?: SearchTarget;
  /** 選んだ種類に関係する条件。 */
  filters: SearchFilters;
  /** 「条件を消す」を出すか。 */
  showsClear: boolean;
  categories: CategoryGroup[];
  categoriesFailure?: { retrying: boolean; onRetry: () => void };
  /** この条件で見つかる件数。まだわからなければ省略する。 */
  count?: number;
  onChange: (changed: SearchFilters) => void;
  onClear: () => void;
};

/** 条件のボタンの並び。 */
export function FilterBar({
  group,
  today,
  target,
  filters,
  showsClear,
  categories,
  categoriesFailure,
  count,
  onChange,
  onClear,
}: Props) {
  const { member, period, from, to } = filters;
  // 「クリア」で消したときに、入力中の日付の欄も作り直す。
  const [periodKey, setPeriodKey] = useState(0);
  const groups = categories.filter(
    ({ key }) => !target || key === keyOf(target),
  );
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
      <Filter
        title="メンバー"
        value={member && (ownerName(member, group.members) ?? "")}
        count={count}
        onClear={() => onChange({ member: undefined })}
      >
        <MemberOptions
          group={group}
          value={member}
          onChange={(member) => onChange({ member })}
        />
      </Filter>
      {target !== "todo" && (
        <Filter
          title="カテゴリ"
          value={categoriesLabel(groups, filters)}
          count={count}
          onClear={() =>
            onChange({ eventCategories: undefined, entryCategories: undefined })
          }
        >
          <CategoryOptions
            groups={groups}
            value={filters}
            onChange={onChange}
            failure={categoriesFailure}
          />
        </Filter>
      )}
      <Filter
        title="期間"
        value={
          period
            ? periodName(period)
            : from || to
              ? rangeLabel({ from, to }, today)
              : undefined
        }
        count={count}
        onClear={() => {
          setPeriodKey((key) => key + 1);
          onChange({ period: undefined, from: undefined, to: undefined });
        }}
      >
        <PeriodOptions
          key={periodKey}
          today={today}
          value={filters}
          onChange={onChange}
        />
      </Filter>
      {showsClear && (
        <button
          type="button"
          onClick={onClear}
          className="-my-1.5 ml-auto min-h-11 cursor-pointer text-xs font-medium text-link"
        >
          条件を消す
        </button>
      )}
    </div>
  );
}

const keyOf = (target: SearchTarget) =>
  target === "event" ? "eventCategories" : "entryCategories";

/** 1つ目の名前と、ほかの件数。選んでいなければundefined。 */
function categoriesLabel(
  groups: CategoryGroup[],
  { eventCategories = [], entryCategories = [] }: SearchFilters,
) {
  const ids = [...eventCategories, ...entryCategories];
  if (ids.length === 0) return undefined;
  const first = groups
    .flatMap(({ items = [] }) => items)
    .find(({ id }) => id === ids[0])?.name;
  // 一覧を読み終わるまでは、名前がわからない。
  if (!first) return `${ids.length}件`;
  return ids.length === 1 ? first : `${first}ほか${ids.length - 1}件`;
}

type FilterProps = {
  title: string;
  /** 選んだ条件の名前。省略すると選んでいない。 */
  value?: string;
  count?: number;
  onClear: () => void;
  children: ReactNode;
};

/** 条件のボタン1つと、押すと開く選ぶ画面。 */
function Filter({ title, value, count, onClear, children }: FilterProps) {
  const [opened, setOpened] = useState<"sheet" | "popover">();
  const chip = useRef<HTMLButtonElement>(null);
  const close = () => setOpened(undefined);
  const isSelected = value !== undefined;
  const clear = isSelected && (
    <button
      type="button"
      onClick={(event) => {
        // 押したボタンは消えるので、開いている画面に移る。
        event.currentTarget
          .closest<HTMLElement>("[role=dialog]")
          ?.focus({ preventScroll: true });
        onClear();
      }}
      className="-my-1.5 min-h-11 min-w-11 cursor-pointer text-[13px] font-medium text-link"
    >
      クリア
    </button>
  );

  return (
    <Popover.Root
      open={opened === "popover"}
      onOpenChange={(open) => !open && close()}
    >
      <Popover.Anchor asChild>
        <button
          ref={chip}
          type="button"
          aria-label={isSelected ? `${title}: ${value}` : title}
          aria-haspopup="dialog"
          aria-expanded={opened !== undefined}
          onClick={() =>
            setOpened(opened ? undefined : isWide() ? "popover" : "sheet")
          }
          className={cn(
            // 見た目は32pxのまま、押せる範囲を44pxに広げる。
            "relative flex h-8 max-w-full cursor-pointer items-center gap-2 rounded-full border px-3 text-[13px] font-medium outline-offset-2 before:absolute before:inset-x-0 before:-inset-y-[7px] focus-visible:outline-2 focus-visible:outline-link",
            isSelected ? "border-ink bg-ink text-white" : "border-line",
          )}
        >
          <span className="truncate">{value || title}</span>
          <svg
            aria-hidden="true"
            viewBox="0 0 8 5"
            className="h-[5px] w-2 shrink-0 overflow-visible fill-none stroke-current stroke-[1.5] [stroke-linecap:round] [stroke-linejoin:round]"
          >
            <path d="M0 0 4 4 8 0" />
          </svg>
        </button>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          aria-label={title}
          align="start"
          sideOffset={8}
          collisionPadding={12}
          tabIndex={-1}
          // ボタンを押して閉じるときに、閉じた直後にもう一度開かないようにする。
          onInteractOutside={(event) => {
            if (chip.current?.contains(event.target as Node)) {
              event.preventDefault();
            }
          }}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (event.currentTarget as HTMLElement).focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            chip.current?.focus();
          }}
          className="z-20 max-h-(--radix-popover-content-available-height) w-[340px] overflow-y-auto rounded-xl border border-line bg-white px-4 py-3 shadow-lg outline-none"
        >
          {clear && <div className="flex justify-end">{clear}</div>}
          {children}
        </Popover.Content>
      </Popover.Portal>
      {opened === "sheet" && (
        <Sheet
          title={title}
          aside={clear}
          onClose={close}
          onReturnFocus={() => chip.current?.focus()}
          footer={
            <Button onClick={close}>
              {count === undefined ? "閉じる" : `${count}件を表示`}
            </Button>
          }
        >
          <div className="px-1">{children}</div>
        </Sheet>
      )}
    </Popover.Root>
  );
}

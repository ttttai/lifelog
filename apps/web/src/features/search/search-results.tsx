import type { LocalDate } from "@lifelog/contract";
import { type ReactNode, type Ref, useRef } from "react";
import { Button } from "../../components/ui/button";
import { CheckMark } from "../../components/ui/checkbox";
import { cn } from "../../lib/cn";
import { weekdayName } from "../../lib/date-label";
import { formatSignedYen, formatYen } from "../../lib/yen";
import { distanceLabel } from "./distance-label";
import type { SearchItem } from "./search-item";
import { searchSections, takeSections } from "./search-sections";

/** 詳細か編集に進むリンク。 */
export type RenderLink = (
  item: SearchItem,
  props: {
    ref: Ref<HTMLAnchorElement>;
    className: string;
    onClick: () => void;
    children: ReactNode;
  },
) => ReactNode;

type Props = {
  items: SearchItem[];
  today: LocalDate;
  /** 出す件数。 */
  count: number;
  onShowMore: () => void;
  /** 結果を押して、詳細か編集に進むとき。 */
  onOpen: () => void;
  renderLink: RenderLink;
};

export function SearchResults({
  items,
  today,
  count,
  onShowMore,
  onOpen,
  renderLink,
}: Props) {
  // 続きを出したときに、フォーカスを移す行。
  const firstAdded = useRef<string>(undefined);
  const all = searchSections(items, today);
  const focusIfAdded = (key: string) => (link: HTMLAnchorElement | null) => {
    if (!link || firstAdded.current !== key) return;
    firstAdded.current = undefined;
    link.focus({ preventScroll: true });
  };

  return (
    <>
      {takeSections(all, count).map(({ title, items }) => (
        <section key={title} aria-label={title} className="mb-3">
          <h2 className="mb-2 px-1 text-xs/4 font-bold text-sub">{title}</h2>
          <ul className="flex flex-col gap-1.5">
            {items.map((item) => (
              <li key={item.key}>
                {renderLink(item, {
                  ref: focusIfAdded(item.key),
                  onClick: onOpen,
                  className:
                    "flex min-h-[52px] items-center gap-2.5 rounded-[10px] bg-surface pr-3.5 pl-2 focus-visible:outline-2 focus-visible:outline-link",
                  children: <RowContent item={item} today={today} />,
                })}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {items.length > count && (
        <div className="flex justify-center pt-1">
          <Button
            variant="secondary"
            onClick={() => {
              firstAdded.current = all.flatMap(({ items }) => items)[
                count
              ]?.key;
              onShowMore();
            }}
            className="w-auto px-6 text-sm"
          >
            さらに表示
          </Button>
        </div>
      )}
    </>
  );
}

function RowContent({ item, today }: { item: SearchItem; today: LocalDate }) {
  const { title, details, startDate, colorClass, checkbox, amount } = item;
  // 前の年のものは、見出しに年がある。
  const year = startDate?.slice(0, 4);
  const isLaterYear = year !== undefined && year > today.slice(0, 4);
  return (
    <>
      <p className="w-[50px] shrink-0 text-center tabular-nums">
        {startDate && (
          <>
            <span className="block text-sm/5 font-bold">
              {`${Number(startDate.slice(5, 7))}/${Number(startDate.slice(8))}`}
            </span>
            <span className="block text-[11px]/4 text-sub">
              {weekdayName(startDate)}
            </span>
          </>
        )}
      </p>
      {checkbox ? (
        <span
          className={cn(
            "flex size-[18px] shrink-0 items-center justify-center rounded-[4px] border-[1.5px] border-sub",
            checkbox === "done" ? "bg-sub text-white" : "bg-white",
          )}
        >
          {checkbox === "done" && <CheckMark className="h-[7px] w-2.5" />}
        </span>
      ) : (
        <span
          className={cn(
            "my-3 w-1 shrink-0 self-stretch rounded-xs",
            colorClass,
          )}
        />
      )}
      <div className="min-w-0 flex-1 pt-1.5 pb-2">
        <p className="text-sm/5 font-medium wrap-anywhere">{title}</p>
        <p className="mt-0.5 text-[11px]/4 break-keep text-ink/70 wrap-anywhere">
          {isLaterYear && `${year}年・`}
          {details}
        </p>
      </div>
      {amount ? (
        <p
          className={cn(
            "shrink-0 text-[15px] font-bold tabular-nums",
            amount.kind === "expense" ? "text-expense" : "text-income",
          )}
        >
          {amount.kind === "expense"
            ? formatYen(amount.value)
            : formatSignedYen(amount.value)}
        </p>
      ) : (
        startDate && (
          <p
            className={cn(
              "shrink-0 text-xs text-sub tabular-nums",
              item.isOverdue && "text-danger-ink",
            )}
          >
            {distanceLabel(startDate, today)}
          </p>
        )
      )}
    </>
  );
}

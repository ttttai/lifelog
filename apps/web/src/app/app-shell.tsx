import type { Group } from "@lifelog/contract";
import { Link, Outlet, useMatches, useSearch } from "@tanstack/react-router";
import { Fragment } from "react";
import { useMe } from "../features/auth/use-me";
import { cn } from "../lib/cn";
import { useToday } from "../lib/use-today";
import { dayToAdd } from "./calendar-search";

const items = [
  {
    to: "/",
    label: "カレンダー",
    // 「/」はすべての画面の先頭に当たるので、完全に一致したときだけ選ぶ。
    exact: true,
    icon: "M3 5H19V20H3ZM3 9H19M7 2V6M15 2V6",
  },
  {
    to: "/todos",
    label: "Todo",
    exact: false,
    icon: "M3 3H19V19H3ZM8 11L10 13L14 9",
  },
  {
    to: "/account-book",
    label: "家計簿",
    exact: false,
    icon: "M2 4H20V18H2ZM2 9H20",
  },
  {
    to: "/settings",
    label: "設定",
    exact: false,
    icon: "M4 7H13M17 7H19M4 16H6M10 16H19M17 7A2 2 0 1 1 13 7A2 2 0 1 1 17 7M10 16A2 2 0 1 1 6 16A2 2 0 1 1 10 16",
  },
] as const;

// スマホの「追加」の位置。項目の真ん中にする。
const ADD_INDEX = 2;

export function AppShell() {
  const group = useMe().data?.group;
  const isSubPage = useMatches({
    select: (matches) =>
      matches.some((match) => match.staticData.hideBottomMenu),
  });
  const hideMenu = useMatches({
    select: (matches) => matches.some((match) => match.staticData.hideMenu),
  });
  // グループがなければ、移れる画面がない。
  const showMenu = group && !hideMenu;

  // メニューの有無で画面が作り直されて入力や通信の状態が消えないように、枠は変えない。
  return (
    <div
      className={cn(
        showMenu && "md:flex md:[--bottom-menu:0px]",
        // 固定したメニューに内容が隠れないように、同じ高さを空ける。
        showMenu &&
          !isSubPage &&
          "[--bottom-menu:calc(61px+env(safe-area-inset-bottom))] pb-(--bottom-menu)",
      )}
    >
      {showMenu && (
        <nav
          aria-label="メニュー"
          className={cn(
            "fixed inset-x-0 bottom-0 z-10 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]",
            "md:sticky md:top-0 md:h-dvh md:w-[180px] md:shrink-0 md:border-t-0 md:border-r md:px-4 md:py-6",
            isSubPage && "max-md:hidden",
          )}
        >
          <p className="hidden px-2 text-xl font-bold md:block">LifeLog</p>
          <ul className="flex md:mt-5 md:flex-col md:gap-1.5">
            {/* 見た目とTabの順がそろうように、並べ替えずに、幅ごとの位置に置く。 */}
            <AddItem group={group} className="max-md:hidden" />
            {items.map(({ to, label, exact, icon }, index) => (
              <Fragment key={to}>
                {index === ADD_INDEX && (
                  <AddItem group={group} className="md:hidden" />
                )}
                <li className="flex-1 md:flex-none">
                  <Link
                    to={to}
                    // 1日の詳細を開いてURLにdayが付いても、選んだままにする。
                    activeOptions={{ exact, includeSearch: false }}
                    className="flex h-[60px] flex-col items-center justify-center gap-1 text-[10px] font-medium text-faint aria-[current=page]:text-ink md:h-[42px] md:flex-row md:justify-start md:gap-2.5 md:rounded-[10px] md:px-3 md:text-sm md:text-sub md:aria-[current=page]:bg-surface md:aria-[current=page]:font-bold md:aria-[current=page]:text-ink"
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 22 22"
                      className="size-[22px] fill-none stroke-current stroke-[1.8] [stroke-linecap:round] [stroke-linejoin:round]"
                    >
                      <path d={icon} />
                    </svg>
                    {label}
                  </Link>
                </li>
              </Fragment>
            ))}
          </ul>
        </nav>
      )}
      <div className="min-w-0 flex-1">
        <Outlet />
      </div>
    </div>
  );
}

function AddItem({ group, className }: { group: Group; className: string }) {
  const routeId = useMatches({ select: (matches) => matches.at(-1)?.routeId });
  // 1日の詳細を開いていれば、その日に追加する。
  const { day, event, kind, month, todoMember, view } = useSearch({
    strict: false,
  });
  const today = useToday();
  const authorId = group.myMemberId;
  const isAddingTransaction = routeId === "/transactions/new";
  const isAdding =
    routeId === "/events/new" ||
    routeId === "/todos/new" ||
    isAddingTransaction;
  // 家計簿を表示中なら、支出を追加する。
  const isAccountBook = routeId === "/account-book";
  const addsExpense =
    isAccountBook || (routeId === "/" && view === "account-book");

  return (
    <li
      className={cn(
        "flex flex-1 items-center justify-center md:mb-2.5 md:flex-none",
        className,
      )}
    >
      <Link
        to={
          isAddingTransaction
            ? routeId
            : routeId?.startsWith("/todos")
              ? "/todos/new"
              : addsExpense
                ? "/transactions/new"
                : "/events/new"
        }
        // ほかの画面のURLに残っていても、引き継がない。
        search={{
          day: isAdding || routeId === "/" ? day : undefined,
          event: isAdding ? event : undefined,
          kind: isAddingTransaction
            ? kind
            : addsExpense
              ? "expense"
              : undefined,
        }}
        state={
          // 追加の画面では今と同じ場所になり、入力も履歴も変わらない。
          isAdding ||
          // 担当者は、Todoの一覧で選んでいる人にする。
          (routeId === "/todos"
            ? {
                addDraft: { authorId, title: "", memberId: todoMember ?? null },
              }
            : isAccountBook
              ? {
                  addDraft: {
                    authorId,
                    transactionDate: dayToAdd(month, today),
                  },
                }
              : {})
        }
        activeOptions={{ includeSearch: false }}
        className="flex size-[46px] items-center justify-center gap-1.5 rounded-full bg-ink text-sm font-bold text-white outline-offset-2 md:h-[42px] md:w-full md:rounded-[10px]"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          className="size-4 overflow-visible fill-none stroke-current stroke-[2.2] [stroke-linecap:round] md:size-2.5 md:stroke-[3]"
        >
          <path d="M8 0V16M0 8H16" />
        </svg>
        <span className="max-md:sr-only">追加</span>
      </Link>
    </li>
  );
}

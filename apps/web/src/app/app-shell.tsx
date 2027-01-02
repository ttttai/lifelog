import { Link, Outlet, useMatches, useSearch } from "@tanstack/react-router";
import {
  ArrowLeftRight,
  Calendar,
  ChartLine,
  PiggyBank,
  Plus,
  Settings2,
  SquareCheck,
} from "lucide-react";
import { Fragment } from "react";
import { SavedNoticeProvider } from "../components/saved-notice";
import { useMe } from "../features/auth/use-me";
import { cn } from "../lib/cn";

const items = [
  {
    to: "/",
    label: "カレンダー",
    // 「/」はすべての画面の先頭に当たるので、完全に一致したときだけ選ぶ。
    exact: true,
    Icon: Calendar,
  },
  {
    to: "/todos",
    label: "Todo",
    exact: false,
    Icon: SquareCheck,
  },
  {
    to: "/account-book",
    label: "資産管理",
    exact: false,
    Icon: ChartLine,
  },
  {
    to: "/settings",
    label: "設定",
    exact: false,
    Icon: Settings2,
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
  const isCalendar = useMatches({
    select: (matches) => matches.at(-1)?.routeId === "/",
  });
  const { view } = useSearch({ strict: false });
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
            <AddItem className="max-md:hidden" />
            {items.map(({ to, exact, ...item }, index) => {
              // カレンダーを開いている間は、押すたびに予定と家計簿を切り替える。
              const switchesView = to === "/" && isCalendar;
              // 今の表示ではなく、押すと切り替わる先を出す。
              const opensAccountBook = switchesView && view !== "account-book";
              const { label, Icon } = opensAccountBook
                ? { label: "家計簿", Icon: PiggyBank }
                : item;
              return (
                <Fragment key={to}>
                  {index === ADD_INDEX && <AddItem className="md:hidden" />}
                  <li className="flex-1 md:flex-none">
                    <Link
                      to={to}
                      // ほかの画面から押すと、そのメニューの最初の表示にする。月とメンバーは引き継ぐ。
                      search={{
                        view: opensAccountBook ? "account-book" : undefined,
                      }}
                      // 画面の上の切り替えと同じく、戻るボタンで切り替えをたどらない。
                      replace={switchesView}
                      aria-description={
                        switchesView
                          ? `押すと${label}の表示に切り替わります`
                          : undefined
                      }
                      // 1日の詳細を開いてURLにdayが付いても、選んだままにする。
                      activeOptions={{ exact, includeSearch: false }}
                      className={cn(
                        "group flex h-[60px] flex-col items-center justify-center gap-1 text-[11px] font-medium text-sub aria-[current=page]:font-bold aria-[current=page]:text-ink",
                        // 押せる範囲は列の幅いっぱいのまま、選んでいる項目を、少し内側で囲む。
                        "max-md:relative max-md:isolate max-md:aria-[current=page]:before:absolute max-md:aria-[current=page]:before:inset-[3px] max-md:aria-[current=page]:before:-z-10 max-md:aria-[current=page]:before:rounded-[14px] max-md:aria-[current=page]:before:bg-line",
                        "md:h-[42px] md:flex-row md:whitespace-nowrap md:justify-start md:gap-2.5 md:rounded-[10px] md:px-3 md:text-sm md:aria-[current=page]:bg-surface",
                      )}
                    >
                      <Icon className="size-[22px] max-md:group-aria-[current=page]:stroke-[2.6]" />
                      {label}
                      {switchesView && (
                        <ArrowLeftRight className="size-[13px] stroke-3 max-md:absolute max-md:top-[7px] max-md:left-[calc(50%+14px)] md:-mr-1 md:ml-auto md:shrink-0" />
                      )}
                    </Link>
                  </li>
                </Fragment>
              );
            })}
          </ul>
        </nav>
      )}
      <div className="min-w-0 flex-1">
        {/* 知らせの位置は、上の枠で決めるメニューの高さに合わせるので、枠の中に置く。 */}
        <SavedNoticeProvider>
          <Outlet />
        </SavedNoticeProvider>
      </div>
    </div>
  );
}

function AddItem({ className }: { className: string }) {
  const routeId = useMatches({ select: (matches) => matches.at(-1)?.routeId });
  // 1日の詳細を開いていれば、その日に追加する。
  const { day, event, kind, view } = useSearch({ strict: false });
  const isAddingTransaction = routeId === "/transactions/new";
  const isAdding =
    routeId === "/events/new" ||
    routeId === "/todos/new" ||
    isAddingTransaction;
  // 家計簿を表示中なら、支出を追加する。
  const addsExpense =
    routeId === "/account-book" || (routeId === "/" && view === "account-book");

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
        // 追加の画面では今と同じ場所になり、入力も履歴も変わらない。
        state={isAdding || {}}
        activeOptions={{ includeSearch: false }}
        className="flex size-[46px] items-center justify-center gap-1.5 rounded-full bg-ink text-sm font-bold text-white outline-offset-2 md:h-[42px] md:w-full md:rounded-[10px]"
      >
        {/* 文字との間が広がらないように、印の余白を詰める。 */}
        <Plus className="size-[28px] md:-mx-[4px] md:size-[18px] md:stroke-[2.5]" />
        <span className="max-md:sr-only">追加</span>
      </Link>
    </li>
  );
}

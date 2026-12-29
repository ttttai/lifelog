import {
  type Group,
  type LocalDate,
  type Todo,
  todayInJapan,
} from "@lifelog/contract";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { LoadErrorNotice } from "../../components/load-error";
import { MemberSwitch } from "../../components/member-switch";
import { Button } from "../../components/ui/button";
import { SegmentedControl } from "../../components/ui/segmented-control";
import { cn } from "../../lib/cn";
import { focusHeading } from "../../lib/focus-heading";
import { isShownFor } from "../../lib/member-owner";
import { hasFailed } from "../../lib/query-client";
import { CompletionFailureNotice, CompletionNotice } from "./completion-notice";
import { groupOpenTodos } from "./todo-groups";
import { TodoRow } from "./todo-row";
import { useTodoCompletion } from "./use-todo-completion";
import { useTodoFocus } from "./use-todo-focus";
import { useCompletedTodos, useOpenTodos } from "./use-todos";

/** 一覧の種類。省略すると未完了。 */
export type TodoStatus = "completed";

const STATUSES = [
  { value: "open", label: "未完了" },
  { value: "completed", label: "完了済み" },
] as const;

type Section = { title: string; danger?: boolean; todos: Todo[] };

function openSections(todos: Todo[], today: LocalDate): Section[] {
  const { overdue, upcoming, noDueDate } = groupOpenTodos(todos, today);
  return [
    { title: "期限切れ", danger: true, todos: overdue },
    { title: "これから", todos: upcoming },
    { title: "締切なし", todos: noDueDate },
  ];
}

type Props = {
  group: Group;
  /** 省略すると全体。 */
  member?: string;
  status?: TodoStatus;
  onMemberChange: (member: string | undefined) => void;
  onStatusChange: (status: TodoStatus | undefined) => void;
};

export function TodoListScreen({
  group,
  member,
  status,
  onMemberChange,
  onStatusChange,
}: Props) {
  const isCompleted = status === "completed";
  const openTodos = useOpenTodos(group.id, !isCompleted);
  const completedTodos = useCompletedTodos(group.id, isCompleted);
  const completion = useTodoCompletion(group.id);
  // 最後に押したTodo。次に押すか、取り消すか、画面を離れるまで知らせに出す。
  const [notice, setNotice] = useState<{ todo: Todo; completed: boolean }>();
  const screen = useRef<HTMLElement>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const focus = useTodoFocus();

  const query = isCompleted ? completedTodos : openTodos;
  const loaded = isCompleted
    ? completedTodos.data?.pages.flatMap(({ todos }) => todos)
    : openTodos.data?.todos;
  // 画面に戻ると読み直すので、読んだ日を今日とすれば、分け方も新しくなる。
  const today = todayInJapan(new Date(query.dataUpdatedAt));

  const isShown = ({ completedAt, memberId }: Todo) =>
    (completedAt !== null) === isCompleted && isShownFor(memberId, member);
  // 保存を待つ間に、この一覧へ移ってきたもの。完了済みは新しい順なので、後に押した分が先。
  const arrived = completion.pressed
    .filter(({ id }) => !loaded?.some((todo) => todo.id === id))
    .reverse();
  const todos =
    loaded && [...arrived, ...loaded.map(completion.withPress)].filter(isShown);
  const sections = isCompleted
    ? [{ title: "完了済み", todos: todos ?? [] }]
    : openSections(todos ?? [], today);
  const hasMore = isCompleted && completedTodos.hasNextPage;
  const failed = hasFailed(query);
  const message = todos
    ? todos.length === 0 &&
      !hasMore &&
      `${isCompleted ? "完了済み" : "未完了"}のTodoはありません`
    : !failed && "読み込み中…";

  // 押した行や知らせが消えてもフォーカスを失わないように、先に描き直してから移す。
  const press = async (todo: Todo, completed: boolean) => {
    const saving = completion.setCompleted(todo, completed);
    flushSync(() => setNotice({ todo, completed }));
    undoButton.current?.focus({ preventScroll: true });
    await recover(todo, saving);
  };
  const undo = async ({ todo, completed }: NonNullable<typeof notice>) => {
    const saving = completion.setCompleted(todo, !completed);
    flushSync(() => setNotice(undefined));
    focus.moveTo(todo.id);
    await recover(todo, saving);
  };
  const recover = async (todo: Todo, saving: Promise<boolean>) => {
    if (await saving) return;
    flushSync(() =>
      setNotice((current) =>
        current?.todo.id === todo.id ? undefined : current,
      ),
    );
    // ほかの画面に移った後や、ほかの所を操作しているときは動かさない。
    if (screen.current && document.activeElement === document.body) {
      focus.moveTo(todo.id);
    }
  };

  const showMore = async () => {
    const { data, hasNextPage } = await completedTodos.fetchNextPage();
    // 続きがなくなるとボタンも消えるので、続きの先頭に移る。
    if (hasNextPage || document.activeElement !== moreButton.current) return;
    focus.moveToAdded(
      data?.pages
        .flatMap(({ todos }) => todos)
        .filter(isShown)
        .map(({ id }) => id) ?? [],
    );
  };
  const retry = () =>
    isCompleted && completedTodos.isFetchNextPageError
      ? completedTodos.fetchNextPage()
      : query.refetch();

  return (
    <main
      ref={screen}
      className="flex min-h-[calc(100dvh-var(--bottom-menu,0px))] flex-col pt-[env(safe-area-inset-top)]"
    >
      {/* カレンダーと同じ位置に、見出しと切り替えを置く。 */}
      <header className="flex shrink-0 flex-col lg:h-16 lg:flex-row lg:items-center lg:pr-6">
        <div className="flex h-12 shrink-0 items-center px-5 md:h-16 md:px-6">
          <h1 className="text-[22px] font-bold">Todo</h1>
        </div>
        <div className="flex flex-col gap-2 px-4 pt-1 md:px-6 lg:ml-auto lg:flex-row lg:gap-4 lg:p-0">
          <MemberSwitch
            members={group.members}
            myMemberId={group.myMemberId}
            value={member}
            onChange={onMemberChange}
            className="h-9 md:h-[34px] lg:w-[290px]"
          />
          <SegmentedControl
            label="表示するTodo"
            options={STATUSES}
            value={status ?? "open"}
            onChange={(value) =>
              onStatusChange(value === "open" ? undefined : value)
            }
            className="lg:w-[214px]"
          />
        </div>
      </header>
      {/* 重ねて出す知らせに隠れた行も、最後までスクロールすれば見えるように空ける。 */}
      <div className="px-5 pt-1 pb-20 md:px-6">
        {sections.map(
          ({ title, danger, todos }) =>
            todos.length > 0 && (
              <section key={title} aria-label={title} className="mb-1">
                <h2
                  className={cn(
                    "h-[30px] pt-2 text-xs/4 font-bold text-sub",
                    danger && "text-danger",
                  )}
                >
                  {title}
                </h2>
                <ul>
                  {todos.map((todo) => (
                    <TodoRow
                      key={todo.id}
                      checkboxRef={focus.register(todo.id)}
                      todo={todo}
                      members={group.members}
                      today={today}
                      onChange={(completed) => press(todo, completed)}
                    />
                  ))}
                </ul>
              </section>
            ),
        )}
        {/* 変わったことを読み上げるために、文がないときも置いておく。 */}
        <p
          role="status"
          className="pt-10 text-center text-sm text-sub empty:hidden"
        >
          {message}
        </p>
        {hasMore && (
          <div className="flex justify-center pt-4">
            {/* disabledにするとフォーカスが外れる。 */}
            <Button
              ref={moreButton}
              variant="secondary"
              aria-disabled={completedTodos.isFetchingNextPage || undefined}
              onClick={() => {
                if (!completedTodos.isFetchingNextPage) showMore();
              }}
              className="w-auto px-6 text-sm"
            >
              さらに表示
            </Button>
          </div>
        )}
      </div>
      {/* 高さを持たせずに、下のメニューのすぐ上に重ねる。 */}
      <div className="sticky bottom-(--bottom-menu,0px) z-10 mt-auto h-0">
        <div className="absolute inset-x-3 bottom-[calc(12px+max(0px,env(safe-area-inset-bottom)-var(--bottom-menu,0px)))] mx-auto flex max-w-[380px] flex-col gap-2">
          {failed && (
            <LoadErrorNotice
              retrying={query.isFetching}
              onRetry={retry}
              className="static w-full"
            />
          )}
          {completion.failure && (
            <CompletionFailureNotice
              failure={completion.failure}
              onDismiss={() => {
                completion.dismissFailure();
                focusHeading();
              }}
            />
          )}
          <CompletionNotice
            notice={notice}
            undoRef={undoButton}
            onUndo={undo}
            onDismiss={() => {
              setNotice(undefined);
              focusHeading();
            }}
          />
        </div>
      </div>
    </main>
  );
}

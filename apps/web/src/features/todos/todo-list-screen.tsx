import type { Group, LocalDate, Todo } from "@lifelog/contract";
import { useState } from "react";
import { flushSync } from "react-dom";
import { LoadErrorNotice } from "../../components/load-error";
import { MemberSwitch } from "../../components/member-switch";
import { NoticeStack } from "../../components/saved-notice";
import { SearchLink } from "../../components/search-link";
import { Button } from "../../components/ui/button";
import { SegmentedControl } from "../../components/ui/segmented-control";
import { cn } from "../../lib/cn";
import { isShownFor } from "../../lib/member-owner";
import { observeHeight } from "../../lib/observe-height";
import { hasFailed } from "../../lib/query-client";
import { useRepeatedTap } from "../../lib/use-repeated-tap";
import { useToday } from "../../lib/use-today";
import { CompletionFailureNotice, CompletionNotice } from "./completion-notice";
import { createTodoFocus } from "./todo-focus";
import { groupOpenTodos } from "./todo-groups";
import { TodoRow } from "./todo-row";
import { useTodoCompletion } from "./use-todo-completion";
import { useCompletedTodos, useOpenTodos } from "./use-todos";

/** 一覧の種類。省略すると未完了。 */
export type TodoStatus = "completed";

const STATUSES = [
  { value: "open", label: "未完了" },
  { value: "completed", label: "完了済み" },
] as const;

const LOADING = "読み込み中…";

type Section = { title: string; danger?: boolean; todos: Todo[] };

function openSections(todos: Todo[], today: LocalDate): Section[] {
  const { overdue, upcoming, noDueDate } = groupOpenTodos(todos, today);
  return [
    { title: "期限切れ", danger: true, todos: overdue },
    { title: "締切あり", todos: upcoming },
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
  const [loadingMore, setLoadingMore] = useState(false);
  const [noticesHeight, setNoticesHeight] = useState(0);
  // 描くたびに測り直さないように、同じ関数を渡し続ける。
  const [measureNotices] = useState(() => observeHeight(setNoticesHeight));
  const [focus] = useState(createTodoFocus);
  const repeatedTap = useRepeatedTap();
  const today = useToday();

  const query = isCompleted ? completedTodos : openTodos;
  const loaded = isCompleted
    ? completedTodos.data?.pages.flatMap(({ todos }) => todos)
    : openTodos.data?.todos;
  const isShown = ({ completedAt, memberId }: Todo) =>
    (completedAt !== null) === isCompleted && isShownFor(memberId, member);
  // 保存を待つ間に、この一覧へ移ってきたもの。完了済みは新しい順なので、後に押した分が先。
  const arrived = completion.pressed
    .filter(({ id }) => !loaded?.some((todo) => todo.id === id))
    .reverse();
  const current = loaded && [...arrived, ...loaded.map(completion.withPress)];
  const todos = current?.filter(isShown);
  const sections = isCompleted
    ? [{ title: "完了済み", todos: todos ?? [] }]
    : openSections(todos ?? [], today);
  const hasMore = isCompleted && completedTodos.hasNextPage;
  const failed = hasFailed(query);
  const lastPage = completedTodos.data?.pages.slice(1).at(-1);
  // 続きを読んでも何も増えないと、押しても変わらないように見える。
  const nothingAdded =
    hasMore &&
    lastPage &&
    !lastPage.todos.map(completion.withPress).some(isShown);
  const emptyMessage = hasMore
    ? "ここまでに当てはまるTodoはありません"
    : `${isCompleted ? "完了済み" : "未完了"}のTodoはありません`;
  const result =
    todos?.length === 0
      ? emptyMessage
      : nothingAdded && "読み込んだ続きに、当てはまるTodoはありません";
  // 同じ文のままだと、もう一度読んだことが読み上げられない。
  const message = todos
    ? result && loadingMore
      ? LOADING
      : result
    : !failed && LOADING;

  // 相手の操作などで知らせと違う状態になったら、元に戻すものがない。
  if (
    notice &&
    current?.some(
      ({ id, completedAt }) =>
        id === notice.todo.id && (completedAt !== null) !== notice.completed,
    )
  ) {
    setNotice(undefined);
  }

  const press = (todo: Todo, completed: boolean) => {
    if (repeatedTap.isRepeated(todo.id)) return;
    repeatedTap.remember(todo.id);
    focus.rememberRow(todo.id);
    completion.setCompleted(todo, completed, () =>
      setNotice((current) =>
        current?.todo.id === todo.id ? undefined : current,
      ),
    );
    // 押した行が消えてもフォーカスを失わないように、先に描き直してから移す。
    flushSync(() => setNotice({ todo, completed }));
    focus.toUndo();
  };
  const undo = (undone: NonNullable<typeof notice>) => {
    const { todo, completed } = undone;
    completion.setCompleted(todo, !completed, ({ deleted }) => {
      // 行はまた消えるので、もう一度試せるように知らせを戻す。
      if (deleted || focus.hasUndo()) return;
      const wasOnTodo = focus.isOnTodo(todo.id);
      focus.rememberRow(todo.id);
      flushSync(() => setNotice(undone));
      if (wasOnTodo) focus.toUndo();
    });
    flushSync(() => setNotice(undefined));
    focus.toTodo(todo.id);
  };

  const showMore = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    const pageCount = completedTodos.data?.pages.length ?? 0;
    let next = await completedTodos.fetchNextPage();
    // 完了にすると読み込みが取り消されるので、その後の読み直しを待って続ける。
    while (
      focus.isMounted() &&
      !next.isError &&
      next.hasNextPage &&
      (next.data?.pages.length ?? 0) <= pageCount
    ) {
      next = await completedTodos.fetchNextPage({ cancelRefetch: false });
    }
    setLoadingMore(false);
    // 続きがなくなるとボタンも消えるので、続きの先頭に移る。
    if (next.hasNextPage || !focus.isOnMore()) return;
    focus.toAdded(
      next.data?.pages
        .flatMap(({ todos }) => todos)
        .filter(isShown)
        .map(({ id }) => id) ?? [],
    );
  };
  const retry = () =>
    isCompleted && completedTodos.isFetchNextPageError
      ? showMore()
      : query.refetch();

  return (
    <main
      ref={focus.screenRef}
      className="flex min-h-[calc(100dvh-var(--bottom-menu,0px))] flex-col pt-[env(safe-area-inset-top)]"
    >
      {/* カレンダーと同じ位置に、見出しと切り替えを置く。 */}
      <header className="flex shrink-0 flex-col lg:h-16 lg:flex-row lg:items-center lg:pr-6">
        <div className="flex h-12 shrink-0 items-center pr-4 pl-5 md:h-16 md:px-6 lg:pr-0">
          <h1 className="text-[22px] font-bold">Todo</h1>
          <SearchLink target="todo" className="ml-auto lg:ml-2" />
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
      <div
        className="px-5 pt-1 md:px-6"
        style={{ paddingBottom: Math.max(80, noticesHeight + 24) }}
        onClickCapture={repeatedTap.onClickCapture}
      >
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
                      checkboxRef={focus.checkboxRef(todo.id)}
                      linkRef={focus.buttonRef}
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
          className={cn(
            "text-center text-sm text-sub empty:hidden",
            todos?.length ? "pt-4" : "pt-10",
          )}
        >
          {message}
        </p>
        {hasMore && (
          <div className="flex justify-center pt-4">
            {/* disabledにするとフォーカスが外れる。 */}
            <Button
              ref={focus.moreRef}
              variant="secondary"
              aria-disabled={loadingMore || undefined}
              onClick={showMore}
              className="w-auto px-6 text-sm"
            >
              さらに表示
            </Button>
          </div>
        )}
      </div>
      {/* 高さを持たせずに、下のメニューのすぐ上に重ねる。 */}
      <div className="sticky bottom-(--bottom-menu,0px) z-10 mt-auto h-0">
        <NoticeStack
          ref={measureNotices}
          className="absolute inset-x-3 bottom-[calc(12px+max(0px,env(safe-area-inset-bottom)-var(--bottom-menu,0px)))] mx-auto max-w-[380px]"
        >
          {failed && (
            <LoadErrorNotice
              retrying={query.isFetching}
              onRetry={retry}
              buttonRef={focus.buttonRef}
            />
          )}
          {completion.failures.length > 0 && (
            <CompletionFailureNotice
              failures={completion.failures}
              closeRef={focus.buttonRef}
              onDismiss={completion.dismissFailure}
            />
          )}
          <CompletionNotice
            notice={notice}
            undoRef={focus.undoRef}
            closeRef={focus.closeRef}
            onUndo={undo}
            onDismiss={() => setNotice(undefined)}
          />
        </NoticeStack>
      </div>
    </main>
  );
}

import type { Group, LocalDate } from "@lifelog/contract";
import { Link } from "@tanstack/react-router";
import { useId, useRef, useState } from "react";
import { RETRYING, RetryButton } from "../../components/load-error";
import { dateLabel, weekdayName } from "../../lib/date-label";
import { ownerOf } from "../../lib/member-owner";
import { hasFailed } from "../../lib/query-client";
import { retryWithFocus } from "../../lib/retry-with-focus";
import { CompletionFailureNotice } from "./completion-notice";
import { TodoCards } from "./todo-cards";
import { createTodoFocus } from "./todo-focus";
import { sortEventTodos } from "./todo-groups";
import { useTodoCompletion } from "./use-todo-completion";
import { useEventTodos } from "./use-todos";

type Props = { group: Group; eventId: string; today: LocalDate };

/** 予定の画面に出す、その予定に紐づくTodo。 */
export function EventTodos({ group, eventId, today }: Props) {
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const query = useEventTodos(group.id, eventId);
  const completion = useTodoCompletion(group.id);
  const [focus] = useState(createTodoFocus);
  const todos =
    query.data && sortEventTodos(query.data.todos.map(completion.withPress));
  const failed = hasFailed(query);
  const message = todos
    ? todos.length === 0 && "Todoはありません"
    : !failed
      ? "読み込み中…"
      : // 同じ文のままだと、もう一度失敗しても読み上げられない。
        query.isFetching
        ? RETRYING
        : "Todoを読み込めませんでした";

  return (
    <section
      ref={focus.screenRef}
      aria-labelledby={headingId}
      className="-mx-1 pt-[18px]"
    >
      <h3
        ref={heading}
        id={headingId}
        tabIndex={-1}
        className="px-1 text-xs font-bold text-sub outline-none"
      >
        紐づくTodo
      </h3>
      {/* 変わったことを読み上げるために、文がないときも置いておく。 */}
      <p role="status" className="px-1 pt-2 text-sm text-sub empty:hidden">
        {message}
      </p>
      {!todos && failed && (
        <RetryButton
          retrying={query.isFetching}
          onRetry={() =>
            retryWithFocus(query.refetch, () => heading.current?.focus())
          }
          className="mx-1 mt-3 text-sm"
        />
      )}
      {todos && todos.length > 0 && (
        <TodoCards
          todos={todos}
          members={group.members}
          details={({ dueDate, memberId }) => [
            dueDate && `${dateLabel(dueDate, today)}(${weekdayName(dueDate)})`,
            ownerOf(memberId, group.members).name,
          ]}
          focus={focus}
          onChange={completion.setCompleted}
          className="gap-2"
        />
      )}
      {completion.failures.length > 0 && (
        <div className="pt-2">
          <CompletionFailureNotice
            failures={completion.failures}
            closeRef={focus.buttonRef}
            onDismiss={completion.dismissFailure}
          />
        </div>
      )}
      <Link
        to="/todos/new"
        search={{ event: eventId }}
        className="mt-1 inline-flex min-h-11 items-center px-1 text-sm font-medium text-link"
      >
        ＋ この予定のTodoを追加
      </Link>
    </section>
  );
}

import type { Group, Todo } from "@lifelog/contract";
import { Link } from "@tanstack/react-router";
import { useId, useRef, useState } from "react";
import { cn } from "../../lib/cn";
import { isShownFor, ownerOf } from "../../lib/member-owner";
import { CompletionFailureNotice } from "./completion-notice";
import { TodoCheckbox } from "./todo-checkbox";
import {
  type CompletionFailure,
  useTodoCompletion,
} from "./use-todo-completion";

type RowProps = {
  todo: Todo;
  members: Group["members"];
  /** この行の、保存できなかった理由。 */
  failure?: CompletionFailure;
  onChange: (completed: boolean) => void;
  onDismissFailure: () => void;
};

function DayTodo({
  todo,
  members,
  failure,
  onChange,
  onDismissFailure,
}: RowProps) {
  const checkbox = useRef<HTMLInputElement>(null);
  const completed = todo.completedAt !== null;
  const details = [
    ownerOf(todo.memberId, members).name,
    todo.eventTitle && `${todo.eventTitle}に紐づけ`,
  ];
  return (
    <li>
      <div className="flex min-h-[52px] items-center rounded-[10px] bg-surface pl-3">
        <TodoCheckbox
          ref={checkbox}
          todo={todo}
          members={members}
          onChange={onChange}
        />
        <Link
          to="/todos/$todoId/edit"
          params={{ todoId: todo.id }}
          className="min-w-0 flex-1 self-stretch rounded-[10px] pt-1.5 pr-3.5 pb-2 pl-3 focus-visible:outline-2 focus-visible:outline-link"
        >
          <p
            className={cn(
              "text-sm/5 font-medium wrap-anywhere",
              completed && "text-faint",
            )}
          >
            {todo.title}
          </p>
          <p
            className={cn(
              "mt-0.5 text-[11px]/4 text-sub wrap-anywhere",
              completed && "text-faint",
            )}
          >
            {details.filter(Boolean).join("・")}
          </p>
        </Link>
      </div>
      {failure && (
        <div className="pt-1.5">
          <CompletionFailureNotice
            failures={[failure]}
            onDismiss={() => {
              onDismissFailure();
              checkbox.current?.focus({ preventScroll: true });
            }}
          />
        </div>
      )}
    </li>
  );
}

type Props = {
  group: Group;
  /** その日が締切のもの。押して保存を待つ分も反映し、出す順に並べて渡す。 */
  todos: Todo[];
  /** 省略すると全体。 */
  member?: string;
};

/** 1日の詳細に出す、その日が締切のTodo。なければ見出しも出さない。 */
export function DayTodos({ group, todos, member }: Props) {
  const headingId = useId();
  const completion = useTodoCompletion(group.id);
  // 押した行が指の下から動かないように、開いたときの順を保つ。後から増えたものは最後に足す。
  const [order, setOrder] = useState(() => todos.map(({ id }) => id));
  const added = todos.filter(({ id }) => !order.includes(id));
  if (added.length > 0) setOrder([...order, ...added.map(({ id }) => id)]);

  const shown = order.flatMap((id) =>
    todos.filter((todo) => todo.id === id && isShownFor(todo.memberId, member)),
  );
  const failureOf = (todoId: string) =>
    completion.failures.find(({ todo }) => todo.id === todoId);
  // 相手が削除して、行がなくなったものなど。
  const withoutRow = completion.failures.filter(
    (failure) => !shown.some(({ id }) => id === failure.todo.id),
  );

  return (
    <>
      {shown.length > 0 && (
        <section aria-labelledby={headingId}>
          <h3 id={headingId} className="px-1 text-xs font-bold text-sub">
            Todo
          </h3>
          <ul className="flex flex-col gap-1.5 pt-2">
            {shown.map((todo) => (
              <DayTodo
                key={todo.id}
                todo={todo}
                members={group.members}
                failure={failureOf(todo.id)}
                onChange={(completed) =>
                  completion.setCompleted(todo, completed)
                }
                onDismissFailure={() => completion.dismissFailureOf([todo.id])}
              />
            ))}
          </ul>
        </section>
      )}
      {withoutRow.length > 0 && (
        <CompletionFailureNotice
          failures={withoutRow}
          onDismiss={() =>
            completion.dismissFailureOf(withoutRow.map(({ todo }) => todo.id))
          }
        />
      )}
    </>
  );
}

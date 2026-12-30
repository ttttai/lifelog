import type { Group, Todo } from "@lifelog/contract";
import { Link } from "@tanstack/react-router";
import { cn } from "../../lib/cn";
import { useRepeatedTap } from "../../lib/use-repeated-tap";
import { TodoCheckbox } from "./todo-checkbox";
import type { createTodoFocus } from "./todo-focus";

type Props = {
  todos: Todo[];
  members: Group["members"];
  /** 2行目に「・」でつないで出すもの。空のものは省く。 */
  details: (todo: Todo) => (string | null | undefined)[];
  focus: ReturnType<typeof createTodoFocus>;
  onChange: (todo: Todo, completed: boolean) => void;
  className?: string;
};

/** 予定の画面と1日の詳細に並べるTodo。題名を押すと編集に進む。 */
export function TodoCards({
  todos,
  members,
  details,
  focus,
  onChange,
  className,
}: Props) {
  const repeatedTap = useRepeatedTap();
  const press = (todo: Todo, completed: boolean) => {
    // 並べ替えや、相手が削除していたときに、次の行が指の下に来る。
    if (repeatedTap.isRepeated(todo.id)) return;
    repeatedTap.remember(todo.id);
    onChange(todo, completed);
  };

  return (
    <ul
      className={cn("flex flex-col pt-2", className)}
      onClickCapture={repeatedTap.onClickCapture}
    >
      {todos.map((todo) => (
        <li
          key={todo.id}
          className="flex min-h-[52px] items-center rounded-[10px] bg-surface pl-3"
        >
          <TodoCheckbox
            ref={focus.checkboxRef(todo.id)}
            todo={todo}
            members={members}
            onChange={(completed) => press(todo, completed)}
          />
          <Link
            ref={focus.buttonRef}
            to="/todos/$todoId/edit"
            params={{ todoId: todo.id }}
            className="min-w-0 flex-1 self-stretch rounded-[10px] pt-1.5 pr-3.5 pb-2 pl-3 focus-visible:outline-2 focus-visible:outline-link"
          >
            <p
              className={cn(
                "text-sm/5 font-medium wrap-anywhere",
                todo.completedAt !== null && "text-ink/70",
              )}
            >
              {todo.title}
            </p>
            {/* 灰色の背景では、text-subだと読みにくい。 */}
            <p className="mt-0.5 text-[11px]/4 text-ink/70 wrap-anywhere">
              {details(todo).filter(Boolean).join("・")}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

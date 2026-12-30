import type { Group, Todo } from "@lifelog/contract";
import { useId, useState } from "react";
import { isShownFor, ownerOf } from "../../lib/member-owner";
import { TodoCards } from "./todo-cards";
import { createTodoFocus } from "./todo-focus";

type Props = {
  members: Group["members"];
  /** その日が締切のもの。押して保存を待つ分も反映し、出す順に並べて渡す。 */
  todos: Todo[];
  /** 省略すると全体。 */
  member?: string;
  onChange: (todo: Todo, completed: boolean) => void;
};

/** 1日の詳細に出す、その日が締切のTodo。なければ見出しも出さない。 */
export function DayTodos({ members, todos, member, onChange }: Props) {
  const headingId = useId();
  // 移る行がなければ、画面の見出しではなく、開いているシートに移る。
  const [focus] = useState(createTodoFocus);
  // 押した行が指の下から動かないように、開いたときの順を保つ。後から増えたものは最後に足す。
  const [order, setOrder] = useState(() => todos.map(({ id }) => id));
  const added = todos.filter(({ id }) => !order.includes(id));
  if (added.length > 0) setOrder([...order, ...added.map(({ id }) => id)]);

  const shown = order.flatMap((id) =>
    todos.filter((todo) => todo.id === id && isShownFor(todo.memberId, member)),
  );
  if (shown.length === 0) return null;
  return (
    <section ref={focus.screenRef} aria-labelledby={headingId}>
      <h3 id={headingId} className="px-1 text-xs font-bold text-sub">
        Todo
      </h3>
      <TodoCards
        todos={shown}
        members={members}
        details={({ memberId, eventTitle }) => [
          ownerOf(memberId, members).name,
          eventTitle && `${eventTitle}に紐づけ`,
        ]}
        focus={focus}
        onChange={onChange}
        className="gap-1.5"
      />
    </section>
  );
}

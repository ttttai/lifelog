import {
  type Group,
  isOverdue,
  type LocalDate,
  type Todo,
} from "@lifelog/contract";
import { Link } from "@tanstack/react-router";
import type { Ref } from "react";
import { cn } from "../../lib/cn";
import { dateLabel } from "../../lib/date-label";
import { ownerOf } from "../../lib/member-owner";
import { TodoCheckbox } from "./todo-checkbox";

type Props = {
  checkboxRef: Ref<HTMLInputElement>;
  linkRef: Ref<HTMLAnchorElement>;
  todo: Todo;
  members: Group["members"];
  today: LocalDate;
  onChange: (completed: boolean) => void;
};

/** 一覧の1行。押すと編集に進む。長いタイトルは折り返し、行を高くする。 */
export function TodoRow({
  checkboxRef,
  linkRef,
  todo,
  members,
  today,
  onChange,
}: Props) {
  const { name } = ownerOf(todo.memberId, members);
  const details = [todo.dueDate && dateLabel(todo.dueDate, today), name];
  return (
    // 見える所まで動かすときに、下のメニューと知らせに隠れないようにする。
    <li className="flex scroll-mb-[calc(var(--bottom-menu,0px)+80px)] gap-3 border-b border-line">
      <TodoCheckbox
        ref={checkboxRef}
        todo={todo}
        members={members}
        onChange={onChange}
        className="my-3.5"
      />
      <Link
        ref={linkRef}
        to="/todos/$todoId/edit"
        params={{ todoId: todo.id }}
        className="flex min-w-0 flex-1 gap-3 -outline-offset-2 focus-visible:outline-2 focus-visible:outline-link"
      >
        <p
          className={cn(
            "min-w-0 flex-1 py-[13px] text-sm/5 font-medium wrap-anywhere",
            todo.completedAt !== null && "text-faint",
          )}
        >
          {todo.title}
        </p>
        <p
          className={cn(
            "max-w-1/2 py-[15px] text-right text-xs/4 wrap-anywhere",
            isOverdue(todo, today) ? "text-danger" : "text-sub",
          )}
        >
          {details.filter(Boolean).join("・")}
        </p>
      </Link>
    </li>
  );
}

import { useNavigate, useSearch } from "@tanstack/react-router";
import { TodoListScreen } from "../features/todos/todo-list-screen";
import { knownMember } from "../lib/member-owner";
import type { CalendarSearch } from "./calendar-search";
import type { TodoSearch } from "./todo-search";
import { withGroup } from "./with-group";

// URLから表示するものを決めて、一覧に渡す。
export const Todos = withGroup(function Todos({ group }) {
  const { member, status } = useSearch({ from: "/todos" });
  const navigate = useNavigate();
  // 戻るボタンで切り替えをたどらないように、履歴は置き換える。
  const change = (changed: TodoSearch & Pick<CalendarSearch, "member">) =>
    navigate({
      to: "/todos",
      search: (current) => ({ ...current, ...changed }),
      replace: true,
    });

  return (
    <TodoListScreen
      group={group}
      member={knownMember(group, member)}
      status={status}
      onMemberChange={(member) => change({ member })}
      onStatusChange={(status) => change({ status })}
    />
  );
});

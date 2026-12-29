import { useNavigate, useSearch } from "@tanstack/react-router";
import { TodoListScreen } from "../features/todos/todo-list-screen";
import { knownMember } from "../lib/member-owner";
import type { TodoSearch } from "./todo-search";
import { withGroup } from "./with-group";

// URLから表示するものを決めて、一覧に渡す。
export const Todos = withGroup(function Todos({ group }) {
  const { todoMember, status } = useSearch({ from: "/todos" });
  const navigate = useNavigate();
  // 戻るボタンで切り替えをたどらないように、履歴は置き換える。
  const change = (changed: TodoSearch) =>
    navigate({
      to: "/todos",
      search: (current) => ({ ...current, ...changed }),
      replace: true,
    });

  return (
    <TodoListScreen
      group={group}
      member={knownMember(group, todoMember)}
      status={status}
      onMemberChange={(todoMember) => change({ todoMember })}
      onStatusChange={(status) => change({ status })}
    />
  );
});

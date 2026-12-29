import type { Group, Todo } from "@lifelog/contract";
import type { Ref } from "react";
import { Checkbox } from "../../components/ui/checkbox";
import { ownerOf } from "../../lib/member-owner";

type Props = {
  ref?: Ref<HTMLInputElement>;
  todo: Todo;
  members: Group["members"];
  onChange: (completed: boolean) => void;
  className?: string;
};

/** 担当者の色のチェック欄。 */
export function TodoCheckbox({ todo, members, ...props }: Props) {
  return (
    <Checkbox
      label={`${todo.title}を完了にする`}
      tone={ownerOf(todo.memberId, members).tone}
      checked={todo.completedAt !== null}
      {...props}
    />
  );
}

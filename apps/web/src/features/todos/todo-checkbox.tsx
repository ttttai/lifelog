import type { Todo } from "@lifelog/contract";
import type { Ref } from "react";
import { Checkbox } from "../../components/ui/checkbox";

type Props = {
  ref?: Ref<HTMLInputElement>;
  todo: Todo;
  onChange: (completed: boolean) => void;
  className?: string;
};

export function TodoCheckbox({ todo, ...props }: Props) {
  return (
    <Checkbox
      label={`${todo.title}を完了にする`}
      checked={todo.completedAt !== null}
      {...props}
    />
  );
}

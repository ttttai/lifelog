import type { Group } from "@lifelog/contract";
import { selfFirst } from "../lib/member-owner";
import { ChoiceField } from "./choice-field";

type Props = {
  id: string;
  label: string;
  group: Group;
  value: string;
  error?: string;
  readOnly: boolean;
  onChange: (memberId: string) => void;
};

/** メンバーを1人選ぶ。 */
export function MemberField({ group, ...props }: Props) {
  return (
    <ChoiceField
      options={selfFirst(group).map(({ id, displayName }) => ({
        value: id,
        label: displayName,
      }))}
      {...props}
    />
  );
}

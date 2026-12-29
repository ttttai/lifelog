import type { Group } from "@lifelog/contract";
import { selfFirst } from "../lib/member-owner";
import { ChoiceField } from "./choice-field";

// メンバーの番号と重ならない値。
const EVERYONE = "everyone";

type Props = {
  id: string;
  label: string;
  group: Group;
  /** nullは全員。 */
  value: string | null;
  error?: string;
  readOnly: boolean;
  onChange: (memberId: string | null) => void;
};

/** 誰のものかを選ぶ。 */
export function OwnerField({ group, value, onChange, ...props }: Props) {
  return (
    <ChoiceField
      options={[
        ...selfFirst(group).map(({ id, displayName }) => ({
          value: id,
          label: displayName,
        })),
        { value: EVERYONE, label: "全員" },
      ]}
      value={value ?? EVERYONE}
      onChange={(member) => onChange(member === EVERYONE ? null : member)}
      {...props}
    />
  );
}

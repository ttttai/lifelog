import type { Group } from "@lifelog/contract";
import { selfFirst } from "../lib/member-owner";
import { SegmentedControl } from "./ui/segmented-control";

// メンバーの番号と重ならない値。
const ALL = "all";

type Props = {
  members: Group["members"];
  myMemberId: string;
  /** 省略すると全体。 */
  value?: string;
  onChange: (member: string | undefined) => void;
  className?: string;
};

export function MemberSwitch({
  members,
  myMemberId,
  value,
  onChange,
  className,
}: Props) {
  return (
    <SegmentedControl
      label="表示するメンバー"
      options={[
        { value: ALL, label: "全体" },
        ...selfFirst({ members, myMemberId }).map(({ id, displayName }) => ({
          value: id,
          label: displayName,
        })),
      ]}
      value={value ?? ALL}
      onChange={(member) => onChange(member === ALL ? undefined : member)}
      switchBelow
      className={className}
    />
  );
}

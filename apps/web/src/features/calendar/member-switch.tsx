import type { Group } from "@lifelog/contract";
import { SegmentedControl } from "../../components/ui/segmented-control";

// メンバーの番号と重ならない値。
const ALL = "all";

type Props = {
  members: Group["members"];
  myMemberId: string;
  /** 省略すると全体。グループにいない番号も全体として扱う。 */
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
  // 全体、自分、相手の順。
  const ordered = [...members].sort(
    (a, b) => Number(b.id === myMemberId) - Number(a.id === myMemberId),
  );

  return (
    <SegmentedControl
      label="表示するメンバー"
      options={[
        { value: ALL, label: "全体" },
        ...ordered.map(({ id, displayName }) => ({
          value: id,
          label: displayName,
        })),
      ]}
      value={members.find((member) => member.id === value)?.id ?? ALL}
      onChange={(member) => onChange(member === ALL ? undefined : member)}
      className={className}
    />
  );
}

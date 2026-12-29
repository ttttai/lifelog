import type { Group } from "@lifelog/contract";
import { SegmentedControl } from "../../components/ui/segmented-control";
import { errorId, FieldError } from "./form-row";

// メンバーの番号と重ならない値。
const EVERYONE = "everyone";

type Props = {
  id: string;
  group: Group;
  /** nullは全員。 */
  value: string | null;
  error?: string;
  onChange: (memberId: string | null) => void;
};

export function OwnerField({ id, group, value, error, onChange }: Props) {
  // カレンダーの切り替えと同じく、自分を先にする。
  const members = [...group.members].sort(
    (a, b) =>
      Number(b.id === group.myMemberId) - Number(a.id === group.myMemberId),
  );
  return (
    <div className="pt-2 pb-3">
      <SegmentedControl
        label="誰の予定"
        labelClassName="pb-1 text-xs text-sub"
        errorId={error && errorId(id)}
        options={[
          ...members.map(({ id, displayName }) => ({
            value: id,
            label: displayName,
          })),
          { value: EVERYONE, label: "全員" },
        ]}
        value={value ?? EVERYONE}
        onChange={(member) => onChange(member === EVERYONE ? null : member)}
        className="-mx-1"
      />
      {error && (
        <div className="pt-2">
          <FieldError id={id} error={error} />
        </div>
      )}
    </div>
  );
}

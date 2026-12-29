import type { Group } from "@lifelog/contract";
import { errorId, FieldError } from "./form-row";
import { SegmentedControl } from "./ui/segmented-control";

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
export function OwnerField({
  id,
  label,
  group,
  value,
  error,
  readOnly,
  onChange,
}: Props) {
  // カレンダーの切り替えと同じく、自分を先にする。
  const members = [...group.members].sort(
    (a, b) =>
      Number(b.id === group.myMemberId) - Number(a.id === group.myMemberId),
  );
  return (
    <div className="pt-2 pb-3">
      <SegmentedControl
        label={label}
        labelClassName="pb-1 text-xs text-sub"
        readOnly={readOnly}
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

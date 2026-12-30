import { errorId, FieldError } from "./form-row";
import { SegmentedControl } from "./ui/segmented-control";

type Props<T extends string> = {
  id: string;
  /** 項目の名前。サーバーが返した理由と結び付ける。 */
  name?: string;
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  error?: string;
  readOnly: boolean;
  onChange: (value: T) => void;
};

/** フォームの中で、並べた中から1つを選ぶ。 */
export function ChoiceField<T extends string>({
  id,
  label,
  error,
  ...props
}: Props<T>) {
  return (
    <div className="pt-2 pb-3">
      <SegmentedControl
        label={label}
        labelClassName="pb-1 text-xs text-sub"
        errorId={error && errorId(id)}
        className="-mx-1"
        {...props}
      />
      {error && (
        <div className="pt-2">
          <FieldError id={id} error={error} />
        </div>
      )}
    </div>
  );
}

import { cn } from "../lib/cn";
import { FieldError, FormRow, invalidProps } from "./form-row";
import { inputClass } from "./input-class";

type Props = {
  id: string;
  value: string;
  error?: string;
  readOnly: boolean;
  onChange: (note: string) => void;
};

/** 何行でも書けるメモ。 */
export function NoteField({ id, value, error, readOnly, onChange }: Props) {
  return (
    <FormRow
      label="メモ"
      htmlFor={id}
      errors={<FieldError id={id} error={error} />}
    >
      <textarea
        id={id}
        name="note"
        placeholder="入力する"
        // 中身に合わせて高さを変えられないブラウザでも、改行した分は見せる。
        rows={Math.min(value.split("\n").length, 10)}
        value={value}
        readOnly={readOnly}
        onChange={({ target }) => onChange(target.value)}
        className={cn(
          inputClass,
          "field-sizing-content max-h-80 flex-1 resize-none py-2.5 wrap-anywhere",
          value.includes("\n") && "text-left",
        )}
        {...invalidProps(id, error)}
      />
    </FormRow>
  );
}

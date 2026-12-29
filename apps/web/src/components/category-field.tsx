import type { Ref } from "react";
import type { CategoryChoice } from "../lib/category-choice";
import { cn } from "../lib/cn";
import { CategoryLabel } from "./category-label";
import { Chevron } from "./chevron";
import { errorId, FieldError, FormRow } from "./form-row";
import { inputClass } from "./input-class";

type Props = {
  id: string;
  value: CategoryChoice | null;
  /** 必ず選ぶとき、選ぶ前に出す文。省略すると「なし」。 */
  placeholder?: string;
  error?: string;
  readOnly: boolean;
  /** 選ぶ画面を開く。 */
  onOpen: () => void;
  ref: Ref<HTMLButtonElement>;
};

/** カテゴリを選ぶ画面を開く行。 */
export function CategoryField({
  id,
  value,
  placeholder,
  error,
  readOnly,
  onOpen,
  ref,
}: Props) {
  return (
    <FormRow label="カテゴリ" errors={<FieldError id={id} error={error} />}>
      <button
        ref={ref}
        type="button"
        name="categoryId"
        aria-label={`カテゴリ: ${value?.name ?? placeholder ?? "なし"}`}
        aria-haspopup="dialog"
        aria-describedby={error && errorId(id)}
        data-invalid={error ? "" : undefined}
        aria-disabled={readOnly || undefined}
        onClick={() => {
          if (!readOnly) onOpen();
        }}
        className={cn(
          inputClass,
          "flex flex-1 cursor-pointer items-center justify-end gap-2 py-2 pr-0.5",
          !value && placeholder && "font-normal text-faint",
          error && "text-danger",
        )}
      >
        {!value && placeholder ? (
          placeholder
        ) : (
          <CategoryLabel category={value} />
        )}
        <Chevron />
      </button>
    </FormRow>
  );
}

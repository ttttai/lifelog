import type { Ref } from "react";
import { headerActionClass } from "./sub-header";

/** 見出しの左に置く。 */
export function CancelButton({ onCancel }: { onCancel: () => void }) {
  return (
    <button
      type="button"
      onClick={() => onCancel()}
      className="min-h-11 cursor-pointer text-sm whitespace-nowrap text-sub"
    >
      キャンセル
    </button>
  );
}

/** 見出しの右に置く。formは、保存するフォームのid。 */
export function SaveButton({
  form,
  saving,
  ref,
}: {
  form: string;
  saving: boolean;
  ref?: Ref<HTMLButtonElement>;
}) {
  // disabledにするとフォーカスが外れる。二重の送信はフォームで防ぐ。
  return (
    <button
      ref={ref}
      type="submit"
      form={form}
      aria-disabled={saving || undefined}
      className={headerActionClass}
    >
      保存
    </button>
  );
}

import { useId } from "react";
import { cn } from "../../lib/cn";

type Props<T extends string> = {
  /** フォームの中での項目の名前。 */
  name?: string;
  /** グループの名前。 */
  label: string;
  /** 名前を画面に出すときの見た目。省略すると出さない。 */
  labelClassName?: string;
  /** 選んだ値が正しくない理由の要素のid。 */
  errorId?: string;
  /** 選び直せない間。フォーカスは外さない。 */
  readOnly?: boolean;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
};

// ラジオボタンなので、矢印キーでも選べる。
export function SegmentedControl<T extends string>({
  name,
  label,
  labelClassName = "sr-only",
  errorId,
  readOnly,
  options,
  value,
  onChange,
  className,
}: Props<T>) {
  const radioName = useId();

  return (
    // fieldsetの中では高さを割合や配置で引き継げないので、見た目は内側のdivに持たせる。
    // fieldsetは中身より狭くならないため、min-w-0で長い名前を省略できるようにする。
    <fieldset
      name={name}
      className="min-w-0"
      aria-describedby={errorId}
      aria-disabled={readOnly || undefined}
      data-invalid={errorId ? "" : undefined}
    >
      <legend className={labelClassName}>{label}</legend>
      <div
        className={cn(
          "flex h-[34px] rounded-full bg-surface px-[3px]",
          className,
        )}
      >
        {options.map((option) => (
          // 文字の量や太さで幅が変わらないように、等分する。
          <label
            key={option.value}
            className="relative min-w-0 flex-1 py-[3px]"
          >
            <input
              type="radio"
              name={radioName}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="peer absolute inset-0 cursor-pointer appearance-none outline-none"
            />
            <span className="pointer-events-none relative flex h-full items-center justify-center rounded-full px-2 text-[13px] font-medium text-sub peer-checked:bg-white peer-checked:font-bold peer-checked:text-ink peer-focus-visible:outline-2 peer-focus-visible:outline-link">
              <span className="truncate">{option.label}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

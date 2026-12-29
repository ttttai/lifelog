import type { Ref } from "react";
import { cn } from "../../lib/cn";

export function CheckMark({ className }: { className: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 10 7"
      className={cn(
        "overflow-visible fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round]",
        className,
      )}
    >
      <path d="M0 4L3 7L10 0" />
    </svg>
  );
}

type Props = {
  ref?: Ref<HTMLInputElement>;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
};

export function Checkbox({ ref, label, checked, onChange, className }: Props) {
  return (
    <span className={cn("relative size-[18px] shrink-0", className)}>
      {/* 見た目より広い、44pxの範囲で押せるようにする。 */}
      <input
        ref={ref}
        type="checkbox"
        aria-label={label}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="peer absolute -inset-[13px] cursor-pointer touch-manipulation appearance-none outline-none"
      />
      <span className="pointer-events-none relative flex size-full items-center justify-center rounded-[4px] border-[1.5px] border-sub bg-white text-transparent outline-offset-2 peer-checked:bg-sub peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-link">
        <CheckMark className="h-[7px] w-2.5" />
      </span>
    </span>
  );
}

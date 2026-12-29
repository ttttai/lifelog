import type { Ref } from "react";
import { cn } from "../../lib/cn";
import type { Tone } from "../../lib/member-owner";

// Tailwindが拾えるように、クラス名は組み立てずに書く。
const toneClasses: Record<Tone, string> = {
  first: "border-member-blue peer-checked:bg-member-blue",
  second: "border-member-rose peer-checked:bg-member-rose",
  everyone: "border-everyone peer-checked:bg-everyone",
};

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
  tone: Tone;
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
};

export function Checkbox({
  ref,
  label,
  tone,
  checked,
  onChange,
  className,
}: Props) {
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
      <span
        className={cn(
          "pointer-events-none relative flex size-full items-center justify-center rounded-[4px] border-[1.5px] bg-white text-transparent outline-offset-2 peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-link",
          toneClasses[tone],
        )}
      >
        <CheckMark className="h-[7px] w-2.5" />
      </span>
    </span>
  );
}

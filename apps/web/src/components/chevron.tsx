import { cn } from "../lib/cn";

/** 押すと選べることを示す、右向きの印。 */
export function Chevron({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 5 10"
      className={cn(
        "h-2.5 w-[5px] shrink-0 overflow-visible fill-none stroke-faint stroke-2 [stroke-linecap:round] [stroke-linejoin:round]",
        className,
      )}
    >
      <path d="M0 0L5 5L0 10" />
    </svg>
  );
}

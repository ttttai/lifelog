import { cn } from "../lib/cn";

export function SearchIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 18 18"
      className={cn(
        "size-[18px] shrink-0 fill-none stroke-current stroke-2 [stroke-linecap:round]",
        className,
      )}
    >
      <circle cx="7.5" cy="7.5" r="5.5" />
      <path d="M12 12L16 16" />
    </svg>
  );
}

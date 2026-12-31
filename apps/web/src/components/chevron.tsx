import { ChevronRight } from "lucide-react";
import { cn } from "../lib/cn";

/** 押すと選べることを示す、右向きの印。 */
export function Chevron({ className }: { className?: string }) {
  return (
    <ChevronRight
      // 行の右端や文字との間に余白が入らないように、矢印の形だけを枠にする。大きさは20pxのときと同じ。
      viewBox="9 6 6 12"
      className={cn(
        "h-2.5 w-[5px] shrink-0 overflow-visible stroke-faint",
        className,
      )}
    />
  );
}

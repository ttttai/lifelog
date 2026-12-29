import type { ComponentProps } from "react";
import { cn } from "../lib/cn";

// 1列の画面。広い画面では中央に寄せる。
export function Screen({ className, ...props }: ComponentProps<"main">) {
  return (
    <main
      className={cn(
        "mx-auto flex min-h-[calc(100dvh-var(--bottom-menu,0px))] w-full max-w-[420px] flex-col px-4 py-6",
        className,
      )}
      {...props}
    />
  );
}

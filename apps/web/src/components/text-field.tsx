import { type ComponentProps, useId } from "react";
import { cn } from "../lib/cn";

// 下線だけの大きな入力欄。理由と補足は、入力欄の説明として読み上げる。
export function TextField({
  label,
  note,
  error,
  className,
  ...props
}: ComponentProps<"input"> & {
  label: string;
  note?: string;
  error?: string;
}) {
  const id = useId();
  const errorId = `${id}-error`;
  const noteId = `${id}-note`;
  const describedBy = [error && errorId, note && noteId]
    .filter(Boolean)
    .join(" ");

  return (
    <div>
      <label htmlFor={id} className="block text-xs text-sub">
        {label}
      </label>
      <input
        id={id}
        className={cn(
          // 16px未満にすると、iOSは入力のときに画面を拡大する。
          "w-full rounded-none border-b border-line py-2 text-xl font-bold outline-none focus:border-ink focus:shadow-[0_1px_0_var(--color-ink)]",
          error &&
            "border-danger focus:border-danger focus:shadow-[0_1px_0_var(--color-danger)]",
          className,
        )}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        {...props}
      />
      {error && (
        <p id={errorId} className="mt-1.5 text-xs text-danger">
          {error}
        </p>
      )}
      {note && (
        <p id={noteId} className="mt-1.5 text-xs text-sub">
          {note}
        </p>
      )}
    </div>
  );
}

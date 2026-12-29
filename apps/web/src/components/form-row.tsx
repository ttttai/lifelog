import type { ReactNode } from "react";

/** 入力欄の理由の要素のid。 */
export const errorId = (id: string) => `${id}-error`;

/** 正しくないときに、入力欄と理由を結び付ける属性。 */
export const invalidProps = (id: string, error: string | undefined) => ({
  "aria-invalid": error ? true : undefined,
  "aria-describedby": error ? errorId(id) : undefined,
});

export function FieldError({ id, error }: { id: string; error?: string }) {
  return (
    error && (
      <p id={errorId(id)} className="pb-2.5 text-xs text-danger">
        {error}
      </p>
    )
  );
}

type Props = {
  label: string;
  /** 省略すると、名前は見た目だけになる。入力欄にaria-labelを付ける。 */
  htmlFor?: string;
  children: ReactNode;
  errors?: ReactNode;
};

// 左に名前、右に入力欄を置く行。
export function FormRow({ label, htmlFor, children, errors }: Props) {
  const Label = htmlFor ? "label" : "span";
  return (
    <div className="border-b border-line">
      <div className="flex min-h-[51px] items-center justify-between gap-3">
        <Label
          {...(htmlFor && { htmlFor })}
          className="shrink-0 text-sm text-sub"
        >
          {label}
        </Label>
        {children}
      </div>
      {errors}
    </div>
  );
}

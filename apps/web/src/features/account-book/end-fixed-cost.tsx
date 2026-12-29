import {
  type FixedCost,
  LAST_DATE,
  toYearMonth,
  type YearMonth,
} from "@lifelog/contract";
import { useRef, useState } from "react";
import { clampMonth, MonthField } from "../../components/month-field";
import { ConfirmDialog } from "../../components/ui/confirm-dialog";
import { cn } from "../../lib/cn";
import { monthLabel } from "../../lib/date-label";
import { focusHeading } from "../../lib/focus-heading";

type Props = {
  cost: FixedCost;
  thisMonth: YearMonth;
  pending: boolean;
  /** 最後の月を決める。nullなら取り消す。失敗をここで伝えるときは、failedをtrueにする。 */
  onChange: (
    endMonth: YearMonth | null,
    onDone: (failed: boolean) => void,
  ) => void;
};

/** 最後の月を選んで終了するか、終了を取り消す。 */
export function EndFixedCost({ cost, thisMonth, pending, onChange }: Props) {
  const { name, endMonth, revisions } = cost;
  const last = toYearMonth(LAST_DATE);
  const range = { min: revisions[0]?.effectiveMonth ?? last, max: last };
  // 選んでいる間だけある。
  const [month, setMonth] = useState<YearMonth>();
  const [failed, setFailed] = useState(false);
  // 終了した後も同じボタンを使い、フォーカスが外れないようにする。
  const button = useRef<HTMLButtonElement>(null);
  const change = (next: YearMonth | null) => {
    setFailed(false);
    onChange(next, (failed) => {
      setFailed(failed);
      if (!failed) setMonth(undefined);
    });
  };

  return (
    <div className="flex flex-col items-center pt-8 text-sm">
      <p role="status" className="font-bold empty:hidden">
        {endMonth !== null && `${monthLabel(endMonth)}で終了`}
      </p>
      {failed && month === undefined && (
        <p role="alert" className="pt-1 text-danger">
          取り消せませんでした。もう一度お試しください
        </p>
      )}
      <button
        ref={button}
        type="button"
        aria-disabled={pending || undefined}
        onClick={() => {
          if (pending) return;
          if (endMonth === null) setMonth(clampMonth(thisMonth, range));
          else change(null);
        }}
        className={cn(
          "min-h-11 cursor-pointer px-4 font-medium aria-disabled:cursor-default aria-disabled:opacity-50",
          endMonth === null ? "text-danger" : "text-link",
        )}
      >
        {endMonth === null ? "この固定費を終了" : "終了を取り消す"}
      </button>
      {month !== undefined && (
        <ConfirmDialog
          title={`「${name}」を終了しますか？`}
          description="最後の月までの記録は残り、次の月からは入りません。"
          cancelLabel="キャンセル"
          actionLabel="終了する"
          pending={pending}
          error={
            failed ? "終了できませんでした。もう一度お試しください" : undefined
          }
          onCancel={() => {
            setMonth(undefined);
            setFailed(false);
          }}
          onAction={() => change(month)}
          onReturnFocus={() => {
            // 相手が先に削除していれば、ボタンはない。
            if (button.current) button.current.focus();
            else focusHeading();
          }}
        >
          <div className="px-1 pt-3">
            <MonthField
              label="最後の月"
              {...range}
              value={month}
              readOnly={pending}
              onChange={(next) => {
                if (!pending) setMonth(next);
              }}
            />
          </div>
        </ConfirmDialog>
      )}
    </div>
  );
}

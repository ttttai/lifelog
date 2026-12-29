import type { Todo } from "@lifelog/contract";
import { type Ref, useId } from "react";
import { cn } from "../../lib/cn";
import { ignoreRepeatedTap } from "../../lib/use-repeated-tap";
import type { CompletionFailure } from "./use-todo-completion";

// 長いタイトルは1行で省略する。読み上げでは全体を読む。
function Title({ todo }: { todo: Todo }) {
  return (
    <span className="inline-block max-w-full truncate align-bottom">
      「{todo.title}」
    </span>
  );
}

function CloseButton({
  ref,
  onClick,
}: {
  ref?: Ref<HTMLButtonElement>;
  onClick: () => void;
}) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label="知らせを閉じる"
      onClick={(event) => {
        ignoreRepeatedTap(event);
        onClick();
      }}
      className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg"
    >
      <svg
        aria-hidden="true"
        viewBox="-1 -1 14 14"
        className="size-3 fill-none stroke-current stroke-2 [stroke-linecap:round]"
      >
        <path d="M0 0 12 12M12 0 0 12" />
      </svg>
    </button>
  );
}

const cardClass =
  "flex w-full items-center rounded-xl py-1 pr-1 pl-3 text-[13px]/5 shadow-lg";

type Completion = { todo: Todo; completed: boolean };

type NoticeProps = {
  /** 省略すると、何も出さない。 */
  notice?: Completion;
  undoRef: Ref<HTMLButtonElement>;
  closeRef: Ref<HTMLButtonElement>;
  onUndo: (notice: Completion) => void;
  onDismiss: () => void;
};

/** 完了か取り消しの知らせ。変わったことを読み上げるために、いつも置いておく。 */
export function CompletionNotice({
  notice,
  undoRef,
  closeRef,
  onUndo,
  onDismiss,
}: NoticeProps) {
  const messageId = useId();
  return (
    <div className={cn(notice && [cardClass, "bg-ink text-white"])}>
      <p id={messageId} role="status" className="min-w-0 flex-1">
        {notice && (
          <>
            <Title todo={notice.todo} />
            <span className="inline-block">
              {notice.completed ? "を完了にしました" : "を未完了に戻しました"}
            </span>
          </>
        )}
      </p>
      {notice && (
        <>
          <button
            ref={undoRef}
            type="button"
            aria-describedby={messageId}
            onClick={(event) => {
              ignoreRepeatedTap(event);
              onUndo(notice);
            }}
            className="min-h-11 shrink-0 cursor-pointer rounded-lg px-2 font-bold underline underline-offset-4"
          >
            元に戻す
          </button>
          <CloseButton ref={closeRef} onClick={onDismiss} />
        </>
      )}
    </div>
  );
}

const RETRY = "もう一度お試しください";

// 1件なら何ができなかったかを、2件以上なら件数と名前を出す。
function FailureMessage({ failures }: { failures: CompletionFailure[] }) {
  const [first] = failures;
  if (!first) return null;
  const { todo, completed, deleted } = first;
  if (failures.length === 1) {
    const reason = deleted
      ? "は削除されています"
      : `${completed ? "を完了にできませんでした" : "を未完了に戻せませんでした"}。${RETRY}`;
    return (
      <p>
        <Title todo={todo} />
        {reason}
      </p>
    );
  }
  return (
    <>
      <p>
        {deleted
          ? `${failures.length}件のTodoは削除されています`
          : `${failures.length}件のTodoを保存できませんでした。${RETRY}`}
      </p>
      <p className="line-clamp-2 wrap-anywhere">
        {failures.map(({ todo }) => `「${todo.title}」`).join("")}
      </p>
    </>
  );
}

/** 保存できなかった理由。 */
export function CompletionFailureNotice({
  failures,
  closeRef,
  onDismiss,
}: {
  failures: CompletionFailure[];
  closeRef?: Ref<HTMLButtonElement>;
  onDismiss: () => void;
}) {
  return (
    <div className={cn(cardClass, "border border-line bg-white")}>
      <div role="alert" className="min-w-0 flex-1 py-1 text-danger">
        <FailureMessage failures={failures.filter(({ deleted }) => !deleted)} />
        <FailureMessage failures={failures.filter(({ deleted }) => deleted)} />
      </div>
      <CloseButton ref={closeRef} onClick={onDismiss} />
    </div>
  );
}

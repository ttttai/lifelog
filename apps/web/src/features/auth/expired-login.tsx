import { Dialog } from "radix-ui";
import { type ReactNode, type RefObject, useState } from "react";
import { focusHeading } from "../../lib/focus-heading";

/**
 * 開いている画面を残したまま、全体を覆って出す。置いている間、開いている。
 * シートやダイアログが開いていてもその上に出て、操作と読み上げをここだけにする。
 */
export function ExpiredLogin({
  title,
  message,
  headingRef,
  children,
}: {
  title: string;
  message: ReactNode;
  headingRef: RefObject<HTMLHeadingElement | null>;
  children: ReactNode;
}) {
  // 出した後では、下の画面がinertになってフォーカスが外れているので、描くときに覚える。
  const [returnTo] = useState(() => document.activeElement);

  return (
    <Dialog.Root open>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-30 bg-white" />
        <Dialog.Content
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            headingRef.current?.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (
              returnTo instanceof HTMLElement &&
              returnTo !== document.body &&
              returnTo.isConnected
            ) {
              returnTo.focus({ preventScroll: true });
            } else {
              focusHeading();
            }
          }}
          className="fixed inset-0 z-30 overflow-y-auto overscroll-contain bg-white pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] outline-none"
        >
          <div className="mx-auto flex min-h-full w-full max-w-[420px] flex-col px-4 pt-[24vh] pb-6 text-center">
            <Dialog.Title asChild>
              <h1
                ref={headingRef}
                tabIndex={-1}
                className="text-[34px] leading-tight font-bold"
              >
                {title}
              </h1>
            </Dialog.Title>
            <Dialog.Description className="mt-4 text-sm leading-relaxed text-sub">
              {message}
            </Dialog.Description>
            {children}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

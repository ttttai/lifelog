import { Dialog } from "radix-ui";
import { type ReactNode, useRef, useState } from "react";
import { cn } from "../../lib/cn";
import { observeHeight } from "../../lib/observe-height";
import { usePausedDialog } from "../../lib/paused";
import {
  ignoreOpeningTap,
  ignoreRepeatedTap,
} from "../../lib/use-repeated-tap";
import { useZoomed } from "../../lib/use-zoomed";
import { observeOverflow } from "./observe-overflow";
import { usePullDown } from "./use-pull-down";

type Props = {
  title: string;
  /** 題名の左に置く操作。 */
  leading?: ReactNode;
  /** 題名の右に出すもの。題名の1行の高さに収める。 */
  aside?: ReactNode;
  /** 閉じる操作が重なっても、1回だけ呼ぶ。 */
  onClose: () => void;
  /** 閉じた後に、開く前の場所へフォーカスを戻す。 */
  onReturnFocus: () => void;
  children: ReactNode;
  /** 中身の量が変わっても、スマホでの高さを変えない。768px以上ではいつも変わらない。 */
  fixedHeight?: boolean;
  /** 中身を動かさずに、下の操作の上に重ねて出す知らせ。 */
  notice?: ReactNode;
  /** スクロールしても動かない、下の操作。 */
  footer?: ReactNode;
};

/** 置いている間、開いている。スマホは下から、768px以上は中央に出す。 */
export function Sheet({
  title,
  leading,
  aside,
  onClose,
  onReturnFocus,
  children,
  fixedHeight,
  notice,
  footer,
}: Props) {
  const { paused, held } = usePausedDialog();
  const closed = useRef(false);
  const close = () => {
    if (closed.current) return;
    closed.current = true;
    onClose();
  };
  const panel = useRef<HTMLDivElement>(null);
  const pullDown = usePullDown(panel, close);
  const [scrolls, setScrolls] = useState(false);
  // 描くたびに測り直さないように、同じ関数を渡し続ける。
  const [measure] = useState(() => observeOverflow(setScrolls));
  // 知らせが消えたときに中身の位置が動かないように、一度空けたら閉じるまで残す。
  const [noticeHeight, setNoticeHeight] = useState(0);
  const [measureNotice] = useState(() =>
    observeHeight((height) =>
      setNoticeHeight((current) => Math.max(current, height)),
    ),
  );
  // 拡大中は、1本の指で画面をどの向きにも動かせるようにする。
  const zoomed = useZoomed();
  const pullArea = (enabled: boolean) => ({
    "data-pull-area": enabled && !zoomed ? "" : undefined,
  });
  const pullTouch = zoomed ? "touch-manipulation" : "max-md:touch-pinch-zoom";

  if (held) return null;
  return (
    <Dialog.Root open onOpenChange={close}>
      <Dialog.Portal>
        <Dialog.Overlay
          ref={ignoreOpeningTap}
          inert={paused}
          // Radixは、開いた直後の外側のタップでは閉じないことがある。閉じずに次のタップを
          // 無視しないように、ここでも閉じる。
          onClick={(event) => {
            ignoreRepeatedTap(event);
            close();
          }}
          className="fixed inset-0 z-20 bg-black/35 motion-safe:animate-dim-in"
        />
        <Dialog.Content
          ref={panel}
          inert={paused}
          {...pullDown}
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => {
            // 最初に閉じるボタンではなく、題名を読み上げる。
            event.preventDefault();
            panel.current?.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            onReturnFocus();
          }}
          className={cn(
            "fixed inset-x-0 bottom-0 z-20 flex max-h-[90dvh] min-h-[59dvh] flex-col rounded-t-[20px] bg-white pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] outline-none data-pulling:select-none data-pulling:transition-none max-md:motion-safe:animate-sheet-in max-md:motion-safe:transition-transform md:inset-0 md:m-auto md:h-[min(540px,90dvh)] md:min-h-0 md:w-[390px] md:rounded-[18px] md:px-0",
            fixedHeight && "max-md:h-[75dvh]",
          )}
        >
          <div
            {...pullArea(true)}
            className={cn(
              "relative flex shrink-0 items-center px-5 pt-6 max-md:select-none md:pt-[18px]",
              pullTouch,
            )}
          >
            <div
              data-pull-handle
              className="absolute top-2.5 left-1/2 h-1 w-10 -translate-x-1/2 rounded-xs bg-line md:hidden"
            />
            {/* 押せる範囲は広いまま、題名の高さと間隔を変えない。 */}
            {leading && <div className="-my-1.5 -mr-4">{leading}</div>}
            <Dialog.Title className="text-xl/8 font-bold">{title}</Dialog.Title>
            {/* 768px以上では、右端の閉じるボタンを避ける。 */}
            {aside && <div className="ml-auto pl-2 md:mr-7">{aside}</div>}
            {/* スマホの見た目にはないが、読み上げとキーボードでは使えるようにする。 */}
            <Dialog.Close
              aria-label="閉じる"
              onClick={ignoreRepeatedTap}
              className="flex cursor-pointer items-center justify-center text-sub max-md:sr-only max-md:focus-visible:not-sr-only max-md:focus-visible:ml-auto md:absolute md:top-2.5 md:right-[9px] md:size-11"
            >
              <svg
                aria-hidden="true"
                viewBox="-1 -1 14 14"
                className="size-3.5 fill-none stroke-current stroke-2 [stroke-linecap:round]"
              >
                <path d="M0 0 12 12M12 0 0 12" />
              </svg>
            </Dialog.Close>
          </div>
          {/* スクロールするときは、キーボードでも動かせるようにする。
              しないときは、ここからも引いて閉じられる。 */}
          <div
            ref={measure}
            {...(scrolls && {
              role: "region",
              "aria-label": `${title}の内容`,
              tabIndex: 0,
            })}
            {...pullArea(!scrolls)}
            className={cn(
              "relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3 pb-4 -outline-offset-2 focus-visible:outline-2 focus-visible:outline-link md:pt-4",
              !scrolls && pullTouch,
            )}
          >
            <div>{children}</div>
            {/* 知らせに隠れた中身まで、スクロールできるようにする。
                シートの高さは変えないように、流れから外す。 */}
            <div
              className="absolute w-px"
              style={{ height: noticeHeight && noticeHeight + 24 }}
            />
          </div>
          {notice && (
            <div className="relative">
              <div
                ref={measureNotice}
                className="pointer-events-none absolute inset-x-3 bottom-2 z-10"
              >
                {notice}
              </div>
            </div>
          )}
          <div className="shrink-0 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] md:pb-4">
            {footer}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

import { Screen } from "./screen";
import { Button } from "./ui/button";

const MESSAGE = "サーバーにつながりません";
const RETRY = "もう一度試す";

export function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <Screen className="items-center justify-center gap-4">
      <p role="alert">{MESSAGE}</p>
      <Button onClick={onRetry}>{RETRY}</Button>
    </Screen>
  );
}

/** 表示中の内容を残したまま、位置の基準になる親の下の方に重ねて出す。 */
export function LoadErrorNotice({
  retrying,
  onRetry,
}: {
  retrying: boolean;
  onRetry: () => void;
}) {
  return (
    <div className="absolute inset-x-3 bottom-3 mx-auto flex max-w-[380px] items-center justify-between gap-2 rounded-xl border border-line bg-white py-2 pr-2 pl-4 text-sm shadow-lg">
      {/* 同じ文のままだと、もう一度失敗しても読み上げられない。 */}
      <p role="alert">{retrying ? "もう一度読み込んでいます" : MESSAGE}</p>
      {/* disabledにするとフォーカスが外れる。 */}
      <Button
        aria-disabled={retrying}
        onClick={() => {
          if (!retrying) onRetry();
        }}
        className="w-auto shrink-0"
      >
        {RETRY}
      </Button>
    </div>
  );
}

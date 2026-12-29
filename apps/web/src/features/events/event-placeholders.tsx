import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Screen } from "../../components/screen";
import { BackIcon, backClass, SubHeader } from "../../components/sub-header";
import { Button } from "../../components/ui/button";

export function BackButton({ onBack }: { onBack: () => void }) {
  return (
    <button
      type="button"
      aria-label="戻る"
      onClick={onBack}
      className={backClass}
    >
      <BackIcon />
    </button>
  );
}

// 予定の内容の代わりに出すもの。題名と戻る操作は、いつも出す。
function Placeholder({
  title,
  onBack,
  children,
}: {
  title: string;
  onBack: () => void;
  children: ReactNode;
}) {
  return (
    <Screen className="px-5 pt-1">
      <SubHeader title={title} leading={<BackButton onBack={onBack} />} />
      <div className="flex flex-1 flex-col items-center justify-center gap-4">
        {children}
      </div>
    </Screen>
  );
}

type Props = {
  title: string;
  onBack: () => void;
  /** 読み込めなかった。省略すると、読み込み中。 */
  failed: boolean;
  onRetry: () => void;
};

export function EventLoading({ title, onBack, failed, onRetry }: Props) {
  return (
    <Placeholder title={title} onBack={onBack}>
      {failed ? (
        <>
          <p role="alert">予定を読み込めませんでした</p>
          <Button onClick={onRetry}>もう一度試す</Button>
        </>
      ) : (
        <p role="status" className="text-sub">
          読み込み中…
        </p>
      )}
    </Placeholder>
  );
}

export function EventDeleted({
  title,
  onBack,
}: {
  title: string;
  onBack: () => void;
}) {
  return (
    <Placeholder title={title} onBack={onBack}>
      <p role="alert">この予定は削除されています</p>
      <Link to="/" replace className="text-link underline">
        カレンダーへ戻る
      </Link>
    </Placeholder>
  );
}

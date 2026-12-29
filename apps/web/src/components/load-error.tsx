import { Screen } from "./screen";
import { Button } from "./ui/button";

export function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <Screen className="items-center justify-center gap-4">
      <p role="alert">サーバーにつながりません</p>
      <Button onClick={onRetry}>もう一度試す</Button>
    </Screen>
  );
}

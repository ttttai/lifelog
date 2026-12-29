import { type ErrorComponentProps, Link } from "@tanstack/react-router";
import { Screen } from "../components/screen";
import { Button } from "../components/ui/button";

export function NotFound() {
  return (
    <Screen className="items-center justify-center gap-4">
      <h1 className="text-lg font-bold">ページが見つかりません</h1>
      <Link to="/" className="text-link underline">
        カレンダーへ戻る
      </Link>
    </Screen>
  );
}

export function RouteError({ reset }: ErrorComponentProps) {
  return (
    <Screen className="items-center justify-center gap-4">
      <p role="alert">画面を表示できませんでした</p>
      <Button onClick={reset}>もう一度試す</Button>
    </Screen>
  );
}

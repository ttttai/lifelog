import { Screen } from "../components/screen";

/** 別のタブでログインした後に出す。元の画面は、戻ったときに自分で読み直す。 */
export function LoginComplete() {
  return (
    <Screen className="items-center justify-center gap-4 text-center">
      <h1 className="text-lg font-bold">ログインしました</h1>
      <p className="text-sm text-sub">
        <span className="inline-block">このタブを閉じて、</span>
        <span className="inline-block">元の画面に戻ってください</span>
      </p>
    </Screen>
  );
}

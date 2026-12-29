import { Screen } from "./screen";

export function Loading() {
  return (
    <Screen className="items-center justify-center">
      <p role="status" className="text-sub">
        読み込み中…
      </p>
    </Screen>
  );
}

import { ItemDeleted } from "../../components/item-placeholders";

/** 相手が先に削除していた。開く前の画面に戻れる。 */
export function EntryDeleted({
  message,
  backLabel,
  onBack,
}: {
  message: string;
  backLabel: string;
  onBack: () => void;
}) {
  return (
    <ItemDeleted message={message}>
      <button
        type="button"
        onClick={onBack}
        className="cursor-pointer text-link underline"
      >
        {backLabel}
      </button>
    </ItemDeleted>
  );
}

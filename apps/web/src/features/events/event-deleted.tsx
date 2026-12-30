import { Link } from "@tanstack/react-router";
import { ItemDeleted } from "../../components/item-placeholders";

export function EventDeleted() {
  return (
    <ItemDeleted message="この予定は削除されています">
      <Link to="/" replace className="text-link underline">
        カレンダーへ戻る
      </Link>
    </ItemDeleted>
  );
}

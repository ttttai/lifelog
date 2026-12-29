import type { Group } from "@lifelog/contract";
import { useRouter } from "@tanstack/react-router";
import { useShowSavedNotice } from "../components/saved-notice";
import { useToday } from "../lib/use-today";
import { type SavedRecord, savedElsewhere } from "./saved-elsewhere";

/** 保存した記録が今の画面に出ていなければ、どこにあるかを知らせる。戻った後に呼ぶ。 */
export function useNotifySaved(group: Group) {
  const router = useRouter();
  const today = useToday();
  const showSavedNotice = useShowSavedNotice();
  return (record: SavedRecord) => {
    const { pathname, search } = router.history.location;
    const message = savedElsewhere(
      record,
      { pathname, search: router.options.parseSearch(search) },
      { group, today },
    );
    if (message) showSavedNotice(pathname, message);
  };
}

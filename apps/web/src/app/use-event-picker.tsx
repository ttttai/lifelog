import type { Group } from "@lifelog/contract";
import { useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import { EventPicker } from "../features/events/event-picker";
import type { EventPickerSlot } from "../features/todos/todo-form";
import { useToday } from "../lib/use-today";

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** 紐づく予定を選ぶ画面を開いて積んだ履歴。1つ前は、閉じたフォームになる。 */
    pickingEvent?: true;
  }
}

/** 紐づく予定を選ぶ画面を開け閉めする。ブラウザの「戻る」で、選ぶ画面だけを閉じる。 */
export function useEventPicker(group: Group): EventPickerSlot {
  const navigate = useNavigate();
  const router = useRouter();
  const today = useToday();
  const isOpen = useLocation({
    select: ({ state }) => state.pickingEvent === true,
  });
  // 画面を描き直す前に続けて操作されることがあるので、今の履歴を確かめる。
  const isPicking = () => router.history.location.state.pickingEvent === true;

  return {
    isOpen,
    open() {
      if (isPicking()) return;
      navigate({
        to: ".",
        search: true,
        state: (current) => ({ ...current, pickingEvent: true }),
      });
    },
    close() {
      if (isPicking()) router.history.back();
    },
    render: (props) => <EventPicker group={group} today={today} {...props} />,
  };
}

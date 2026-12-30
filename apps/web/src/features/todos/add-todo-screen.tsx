import {
  type Group,
  type LocalDate,
  type Todo,
  todoProblemMessage,
} from "@lifelog/contract";
import { type ReactNode, useId } from "react";
import { CancelButton, SaveButton } from "../../components/form-header";
import { Screen } from "../../components/screen";
import { SubHeader } from "../../components/sub-header";
import type { AddDraft, KindSwitch } from "../../lib/add-draft";
import { type EventPickerSlot, TodoForm } from "./todo-form";
import { type LinkedEvent, newValues } from "./todo-form-values";
import { useCreateTodo } from "./use-todo-mutations";

type Props = {
  group: Group;
  /** 最初に入れておくもの。 */
  draft: AddDraft;
  /** 最初に紐づけておく予定と、締切日。予定を読み込むまではfalse。 */
  link:
    | {
        event: LinkedEvent | null;
        /** 紐づけるはずの予定が、削除されていた。 */
        isDeleted: boolean;
        dueDate: LocalDate | null;
      }
    | false;
  /** linkがない間、フォームの代わりに出すもの。 */
  loading: ReactNode;
  kindSwitch: KindSwitch;
  eventPicker: EventPickerSlot;
  /** 保存する記録のid。画面を開いている間は変わらない。 */
  recordId: string;
  /** 保存できたときに、この画面を離れていても呼ぶ。 */
  onCreated: () => void;
  onCancel: () => void;
  onSaved: (todo: Todo) => void;
};

export function AddTodoScreen({
  group,
  draft,
  link,
  loading,
  kindSwitch,
  eventPicker,
  recordId,
  onCreated,
  onCancel,
  onSaved,
}: Props) {
  const formId = useId();
  const create = useCreateTodo(group.id, onCreated);
  const saving = create.isPending || create.isSuccess;

  return (
    <Screen className="px-5 pt-1">
      <SubHeader
        title="追加"
        leading={<CancelButton onCancel={onCancel} />}
        action={link && <SaveButton form={formId} saving={saving} />}
      />
      {link ? (
        <TodoForm
          id={formId}
          group={group}
          initialValues={newValues(draft, link)}
          initialErrors={
            link.isDeleted
              ? { eventId: todoProblemMessage("eventId", "event_not_found") }
              : undefined
          }
          header={(draft) => kindSwitch({ draft, saving })}
          eventPicker={eventPicker}
          onSave={(draft, onError) =>
            create.mutate(
              { ...draft, id: recordId },
              { onSuccess: (todo) => onSaved(todo), onError },
            )
          }
        />
      ) : (
        loading
      )}
    </Screen>
  );
}

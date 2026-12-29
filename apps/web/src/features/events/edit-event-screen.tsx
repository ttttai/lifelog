import {
  type Event,
  type Group,
  hourInJapan,
  type LocalDate,
} from "@lifelog/contract";
import { useId, useRef } from "react";
import { ConflictDialog } from "../../components/conflict-dialog";
import { CancelButton, SaveButton } from "../../components/form-header";
import { BackButton, ItemLoading } from "../../components/item-placeholders";
import { Screen } from "../../components/screen";
import { SubHeader } from "../../components/sub-header";
import type { CategoryPickerSlot } from "../../lib/category-choice";
import { hasFailed } from "../../lib/query-client";
import { useEditing } from "../../lib/use-editing";
import { EventDeleted } from "./event-deleted";
import { EventForm } from "./event-form";
import { editValues } from "./event-form-values";
import { useUpdateEvent } from "./use-event-mutations";
import { useEvent } from "./use-events";

type Props = {
  group: Group;
  eventId: string;
  categoryPicker: CategoryPickerSlot;
  /** 紐づくTodoを読み直すために、予定が変わったかもしれないときに呼ぶ。 */
  onChange: () => void;
  /** 予定の日付がわかっていれば渡す。 */
  onClose: (startDate?: LocalDate) => void;
  onSaved: (event: Event) => void;
};

export function EditEventScreen({
  group,
  eventId,
  categoryPicker,
  onChange,
  onClose,
  onSaved,
}: Props) {
  const formId = useId();
  const query = useEvent(group.id, eventId);
  const update = useUpdateEvent(group.id, eventId, onChange);
  const { opened, conflict, handleSaveError } = useEditing(query);
  const saveButton = useRef<HTMLButtonElement>(null);

  // 中身が入れ替わっても見出しは残す。作り直すと、見出しに移したフォーカスが外れる。
  return (
    <Screen className="px-5 pt-1">
      <SubHeader
        title="予定を編集"
        leading={
          opened ? (
            <CancelButton onCancel={() => onClose(opened.startDate)} />
          ) : (
            <BackButton onBack={() => onClose(query.data?.startDate)} />
          )
        }
        action={
          opened && (
            <SaveButton
              ref={saveButton}
              form={formId}
              saving={update.isPending || update.isSuccess}
            />
          )
        }
      />
      {opened === undefined && (
        <ItemLoading
          failureMessage="予定を読み込めませんでした"
          failed={hasFailed(query)}
          retrying={query.isFetching}
          onRetry={() => query.refetch()}
        />
      )}
      {opened === null && <EventDeleted />}
      {opened && (
        <EventForm
          // 最新を読み込んだら、入力を置き換える。
          key={opened.version}
          id={formId}
          group={group}
          initialValues={editValues(opened, hourInJapan(new Date()))}
          categoryPicker={categoryPicker}
          onSave={(draft, onError) =>
            update.mutate(
              { ...draft, version: opened.version },
              {
                onSuccess: (event) => onSaved(event),
                onError: (error) => handleSaveError(error, onError),
              },
            )
          }
        />
      )}
      {conflict && (
        <ConflictDialog conflict={conflict} saveButton={saveButton} />
      )}
    </Screen>
  );
}

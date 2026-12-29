import {
  type Event,
  type Group,
  hourInJapan,
  type LocalDate,
} from "@lifelog/contract";
import { useId, useState } from "react";
import { CancelButton, SaveButton } from "../../components/form-header";
import { Screen } from "../../components/screen";
import { SubHeader } from "../../components/sub-header";
import type { AddDraft, KindSwitch } from "../../lib/add-draft";
import type { CategoryPickerSlot } from "../../lib/category-choice";
import { EventForm } from "./event-form";
import { newValues } from "./event-form-values";
import { useCreateEvent } from "./use-event-mutations";

type Props = {
  group: Group;
  /** 最初に入れておく日付。 */
  day: LocalDate;
  /** 最初に入れておくもの。 */
  draft: AddDraft;
  kindSwitch: KindSwitch;
  categoryPicker: CategoryPickerSlot;
  /** 保存する記録のid。画面を開いている間は変わらない。 */
  recordId: string;
  /** 保存できたときに、この画面を離れていても呼ぶ。 */
  onCreated: () => void;
  onCancel: () => void;
  onSaved: (event: Event) => void;
};

export function AddEventScreen({
  group,
  day,
  draft,
  kindSwitch,
  categoryPicker,
  recordId,
  onCreated,
  onCancel,
  onSaved,
}: Props) {
  const formId = useId();
  const create = useCreateEvent(group.id, onCreated);
  const saving = create.isPending || create.isSuccess;
  const [initialValues] = useState(() =>
    newValues({
      day,
      draft,
      hour: hourInJapan(new Date()),
    }),
  );

  return (
    <Screen className="px-5 pt-1">
      <SubHeader
        title="追加"
        leading={<CancelButton onCancel={onCancel} />}
        action={<SaveButton form={formId} saving={saving} />}
      />
      <EventForm
        id={formId}
        group={group}
        initialValues={initialValues}
        categoryPicker={categoryPicker}
        header={(draft) => kindSwitch({ draft, saving })}
        onSave={(draft, onError) =>
          create.mutate(
            { ...draft, id: recordId },
            {
              onSuccess: (event) => onSaved(event),
              onError,
            },
          )
        }
      />
    </Screen>
  );
}

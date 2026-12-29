import { type Group, hourInJapan, type LocalDate } from "@lifelog/contract";
import { useId, useState } from "react";
import { CancelButton, SaveButton } from "../../components/form-header";
import { Screen } from "../../components/screen";
import { SubHeader } from "../../components/sub-header";
import { EventForm } from "./event-form";
import { newValues } from "./event-form-values";
import { useCreateEvent } from "./use-event-mutations";

type Props = {
  group: Group;
  /** 最初に入れておく日付。 */
  day: LocalDate;
  /** 最初に選んでおくメンバー。省略すると全員。 */
  member?: string;
  onCancel: () => void;
  onSaved: (startDate: LocalDate) => void;
};

export function AddEventScreen({
  group,
  day,
  member,
  onCancel,
  onSaved,
}: Props) {
  const formId = useId();
  const create = useCreateEvent(group.id);
  const [initialValues] = useState(() =>
    newValues({
      day,
      memberId: member ?? null,
      hour: hourInJapan(new Date()),
    }),
  );

  return (
    <Screen className="px-5 pt-1">
      <SubHeader
        title="予定を追加"
        leading={<CancelButton onCancel={onCancel} />}
        action={
          <SaveButton
            form={formId}
            saving={create.isPending || create.isSuccess}
          />
        }
      />
      <EventForm
        id={formId}
        group={group}
        initialValues={initialValues}
        onSave={(draft, onError) =>
          create.mutate(draft, {
            onSuccess: ({ startDate }) => onSaved(startDate),
            onError,
          })
        }
      />
    </Screen>
  );
}

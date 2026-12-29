import type { Group, LocalDate } from "@lifelog/contract";
import { useState } from "react";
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
  const create = useCreateEvent(group.id);
  const [initialValues] = useState(() =>
    newValues({
      day,
      memberId: member ?? null,
      hour: new Date().getHours(),
    }),
  );

  return (
    <EventForm
      title="予定を追加"
      group={group}
      initialValues={initialValues}
      // 保存できてから画面を離れるまでの間も、もう一度送らない。
      saving={create.isPending || create.isSuccess}
      onSave={(draft, onError) =>
        create.mutate(draft, {
          onSuccess: ({ startDate }) => onSaved(startDate),
          onError,
        })
      }
      onCancel={onCancel}
    />
  );
}

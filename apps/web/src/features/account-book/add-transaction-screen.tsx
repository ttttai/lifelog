import type { Group, LocalDate, TransactionKind } from "@lifelog/contract";
import { useId, useState } from "react";
import { CancelButton, SaveButton } from "../../components/form-header";
import { Screen } from "../../components/screen";
import { SubHeader } from "../../components/sub-header";
import type { AddDraft, KindSwitch } from "../../lib/add-draft";
import type { CategoryPickerSlot } from "../../lib/category-choice";
import { TransactionForm } from "./transaction-form";
import { newValues } from "./transaction-form-values";
import { useCreateTransaction } from "./use-transaction-mutations";

type Props = {
  group: Group;
  kind: TransactionKind;
  /** 最初に入れておく日付。 */
  day: LocalDate;
  /** 最初に入れておくもの。 */
  draft: AddDraft;
  kindSwitch: KindSwitch;
  categoryPicker: CategoryPickerSlot;
  /** 保存する記録の番号。画面を開いている間は変わらない。 */
  takeId: () => string;
  onCancel: () => void;
  onSaved: (date: LocalDate) => void;
};

export function AddTransactionScreen({
  group,
  kind,
  day,
  draft,
  kindSwitch,
  categoryPicker,
  takeId,
  onCancel,
  onSaved,
}: Props) {
  const formId = useId();
  const create = useCreateTransaction(group.id);
  const saving = create.isPending || create.isSuccess;
  const [initialValues] = useState(
    () => draft.transaction ?? newValues(day, group.myMemberId),
  );

  return (
    <Screen className="px-5 pt-1">
      <SubHeader
        title="追加"
        leading={<CancelButton onCancel={onCancel} />}
        action={<SaveButton form={formId} saving={saving} />}
      />
      <TransactionForm
        id={formId}
        group={group}
        kind={kind}
        initialValues={initialValues}
        categoryPicker={categoryPicker}
        header={(transaction) => kindSwitch({ draft: { transaction }, saving })}
        onSave={(draft, onError) =>
          create.mutate(
            { ...draft, id: takeId() },
            {
              onSuccess: ({ date }) => onSaved(date),
              onError,
            },
          )
        }
      />
    </Screen>
  );
}

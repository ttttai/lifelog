import type {
  Group,
  LocalDate,
  Transaction,
  TransactionKind,
} from "@lifelog/contract";
import { useId, useState } from "react";
import { CancelButton, SaveButton } from "../../components/form-header";
import { Screen } from "../../components/screen";
import { SubHeader } from "../../components/sub-header";
import type { AddDraft, KindSwitch } from "../../lib/add-draft";
import type {
  CategoryGridSlot,
  CategoryPickerSlot,
} from "../../lib/category-choice";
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
  /** 種類を切り替えて開いた。フォーカスは切り替えに置く。 */
  switched: boolean;
  kindSwitch: KindSwitch;
  categoryGrid: CategoryGridSlot;
  categoryPicker: CategoryPickerSlot;
  /** 保存する記録のid。画面を開いている間は変わらない。 */
  recordId: string;
  /** 保存できたときに、この画面を離れていても呼ぶ。 */
  onCreated: () => void;
  onCancel: () => void;
  onSaved: (transaction: Transaction) => void;
};

export function AddTransactionScreen({
  group,
  kind,
  day,
  draft,
  switched,
  kindSwitch,
  categoryGrid,
  categoryPicker,
  recordId,
  onCreated,
  onCancel,
  onSaved,
}: Props) {
  const formId = useId();
  const create = useCreateTransaction(group.id, onCreated);
  const saving = create.isPending || create.isSuccess;
  const [initialValues] = useState(
    () => draft.transaction ?? newValues(day, group.myMemberId),
  );

  return (
    <Screen className="px-5 pt-1 has-data-amount-keypad:pb-0">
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
        // キーボードでは、矢印キーで続けて切り替えられるようにする。
        startsWithAmount={switched ? "touch" : "always"}
        categoryGrid={categoryGrid}
        categoryPicker={categoryPicker}
        header={(transaction) => kindSwitch({ draft: { transaction }, saving })}
        onSave={(draft, onError) =>
          create.mutate(
            { ...draft, id: recordId },
            {
              onSuccess: (transaction) => onSaved(transaction),
              onError,
            },
          )
        }
      />
    </Screen>
  );
}

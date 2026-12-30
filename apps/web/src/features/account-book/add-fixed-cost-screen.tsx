import {
  FIRST_DATE,
  type FixedCost,
  type Group,
  LAST_DATE,
  toYearMonth,
  type YearMonth,
} from "@lifelog/contract";
import { useId, useState } from "react";
import { CancelButton, SaveButton } from "../../components/form-header";
import { Screen } from "../../components/screen";
import { SubHeader } from "../../components/sub-header";
import type { CategoryPickerSlot } from "../../lib/category-choice";
import { newId } from "../../lib/new-id";
import { FixedCostForm } from "./fixed-cost-form";
import { newContent } from "./fixed-cost-form-values";
import { useCreateFixedCost } from "./use-fixed-cost-mutations";

const MONTHS = {
  label: "いつから",
  min: toYearMonth(FIRST_DATE),
  max: toYearMonth(LAST_DATE),
};

type Props = {
  group: Group;
  /** 最初に選んでおく、始める月。 */
  startMonth: YearMonth;
  categoryPicker: CategoryPickerSlot;
  onClose: () => void;
  onSaved: (fixedCost: FixedCost) => void;
};

export function AddFixedCostScreen({
  group,
  startMonth,
  categoryPicker,
  onClose,
  onSaved,
}: Props) {
  const formId = useId();
  const create = useCreateFixedCost(group.id);
  // 応答が届かずに保存し直しても、同じ固定費になる。
  const [id] = useState(newId);

  return (
    <Screen className="px-5 pt-1">
      <SubHeader
        title="固定費を追加"
        leading={<CancelButton onCancel={onClose} />}
        action={
          <SaveButton
            form={formId}
            saving={create.isPending || create.isSuccess}
          />
        }
      />
      <FixedCostForm
        id={formId}
        group={group}
        initialName=""
        initialMonth={startMonth}
        months={MONTHS}
        contentAt={() => newContent(group)}
        categoryPicker={categoryPicker}
        onSave={(draft, onError) =>
          create.mutate(
            { ...draft, id },
            { onSuccess: (fixedCost) => onSaved(fixedCost), onError },
          )
        }
      />
    </Screen>
  );
}

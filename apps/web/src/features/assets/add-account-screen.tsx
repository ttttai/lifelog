import type { AssetAccount, Group } from "@lifelog/contract";
import { useId, useState } from "react";
import { CancelButton, SaveButton } from "../../components/form-header";
import { Screen } from "../../components/screen";
import { SubHeader } from "../../components/sub-header";
import { focusHeading } from "../../lib/focus-heading";
import { AccountForm } from "./account-form";
import { useCreateAssetAccount } from "./use-asset-mutations";

type Props = {
  group: Group;
  /** 一緒に入れる、月末の金額の名前。 */
  amountLabel: string;
  onCancel: () => void;
  /** 口座は、ここで保存されている。金額はまだなので、入力のまま渡す。 */
  onAdded: (account: AssetAccount, amount: string) => void;
};

/** 月末の記録の途中で口座を足す画面。置いている間、開いている。 */
export function AddAccountScreen({
  group,
  amountLabel,
  onCancel,
  onAdded,
}: Props) {
  const formId = useId();
  const create = useCreateAssetAccount(group.id);
  // URLのパスは変わらないので、画面が替わったことを、ここで伝える。
  const [enter] = useState(() => (element: HTMLElement | null) => {
    if (!element) return;
    window.scrollTo(0, 0);
    focusHeading();
  });

  return (
    <Screen ref={enter} className="px-5 pt-1">
      <SubHeader
        title="口座を追加"
        leading={<CancelButton onCancel={onCancel} />}
        action={
          <SaveButton
            form={formId}
            saving={create.isPending || create.isSuccess}
          />
        }
      />
      <AccountForm
        id={formId}
        group={group}
        initialValues={{ name: "", kind: "bank", memberId: group.myMemberId }}
        amountLabel={amountLabel}
        onSave={({ amount, ...draft }, onError) =>
          create.mutate(draft, {
            onSuccess: (account) => onAdded(account, amount),
            onError,
          })
        }
      />
    </Screen>
  );
}

import {
  type Group,
  isCalendarDate,
  type TransactionKind,
} from "@lifelog/contract";
import { useLocation, useParams, useSearch } from "@tanstack/react-router";
import { AddTransactionScreen } from "../features/account-book/add-transaction-screen";
import { EditTransactionScreen } from "../features/account-book/edit-transaction-screen";
import { CategoryGrid } from "../features/categories/category-grid";
import { useToday } from "../lib/use-today";
import { AddKindSwitch, useAddDraft, useAddIds } from "./add-kind-switch";
import { useCategoryPicker } from "./use-category-picker";
import { useLeave, useLeaveLabel } from "./use-leave";
import { useNotifySaved } from "./use-notify-saved";
import { withGroup } from "./with-group";

export const AddTransaction = withGroup(function AddTransaction({ group }) {
  const { kind } = useSearch({ from: "/transactions/new" });
  // 支出と収入の切り替えでも、ほかの種類と同じように、画面ごと作り直す。
  return <AddOfKind key={kind} group={group} kind={kind} />;
});

function AddOfKind({ group, kind }: { group: Group; kind: TransactionKind }) {
  const { day } = useSearch({ from: "/transactions/new" });
  const today = useToday();
  const draft = useAddDraft(group);
  const { ids, dropDraft } = useAddIds();
  const switched = useLocation({ select: ({ state }) => state.switchedKind });
  const categoryPicker = useCategoryPicker(group);
  const leave = useLeave("/", "account-book");
  const notifySaved = useNotifySaved(group);
  return (
    <AddTransactionScreen
      group={group}
      kind={kind}
      day={day && isCalendarDate(day) ? day : (draft.transactionDate ?? today)}
      draft={draft}
      switched={switched === true}
      kindSwitch={(current) => (
        <AddKindSwitch kind={kind} ids={ids} {...current} />
      )}
      categoryGrid={(props) => <CategoryGrid group={group} {...props} />}
      categoryPicker={categoryPicker}
      recordId={ids[kind]}
      onCreated={dropDraft}
      onCancel={leave}
      onSaved={(transaction) =>
        leave(transaction.date, () =>
          notifySaved({ kind: "transaction", transaction }),
        )
      }
    />
  );
}

export const EditTransaction = withGroup(function EditTransaction({ group }) {
  const { transactionId } = useParams({
    from: "/transactions/$transactionId/edit",
  });
  const categoryPicker = useCategoryPicker(group);
  const leave = useLeave("/", "account-book");
  const notifySaved = useNotifySaved(group);
  return (
    <EditTransactionScreen
      key={transactionId}
      group={group}
      transactionId={transactionId}
      categoryGrid={(props) => <CategoryGrid group={group} {...props} />}
      categoryPicker={categoryPicker}
      backLabel={useLeaveLabel("/")}
      onClose={leave}
      onSaved={(transaction) =>
        leave(transaction.date, () =>
          notifySaved({ kind: "transaction", transaction }),
        )
      }
    />
  );
});

import { toYearMonth } from "@lifelog/contract";
import { useParams, useSearch } from "@tanstack/react-router";
import { AddFixedCostScreen } from "../features/account-book/add-fixed-cost-screen";
import { EditFixedCostScreen } from "../features/account-book/edit-fixed-cost-screen";
import { useToday } from "../lib/use-today";
import { useCategoryPicker } from "./use-category-picker";
import { useLeave, useLeaveLabel } from "./use-leave";
import { useNotifySaved } from "./use-notify-saved";
import { withGroup } from "./with-group";

export const AddFixedCost = withGroup(function AddFixedCost({ group }) {
  const { month } = useSearch({ from: "/fixed-costs/new" });
  const thisMonth = toYearMonth(useToday());
  const leave = useLeave("/account-book");
  const notifySaved = useNotifySaved(group);
  return (
    <AddFixedCostScreen
      group={group}
      // 先の月を見ていたら、その月から始める。
      startMonth={month && month > thisMonth ? month : thisMonth}
      categoryPicker={useCategoryPicker(group)}
      onClose={() => leave()}
      onSaved={(fixedCost) =>
        leave(undefined, () => notifySaved({ kind: "fixedCost", fixedCost }))
      }
    />
  );
});

export const EditFixedCost = withGroup(function EditFixedCost({ group }) {
  const { fixedCostId } = useParams({ from: "/fixed-costs/$fixedCostId/edit" });
  const { from } = useSearch({ from: "/fixed-costs/$fixedCostId/edit" });
  const leave = useLeave("/account-book");
  const notifySaved = useNotifySaved(group);
  return (
    <EditFixedCostScreen
      key={fixedCostId}
      group={group}
      fixedCostId={fixedCostId}
      thisMonth={toYearMonth(useToday())}
      from={from}
      categoryPicker={useCategoryPicker(group)}
      backLabel={useLeaveLabel("/account-book")}
      onClose={() => leave()}
      onSaved={(fixedCost) =>
        leave(undefined, () => notifySaved({ kind: "fixedCost", fixedCost }))
      }
    />
  );
});

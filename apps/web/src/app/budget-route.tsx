import { type Group, parseYearMonth, type YearMonth } from "@lifelog/contract";
import { useQuery } from "@tanstack/react-query";
import { Navigate, useParams, useRouter } from "@tanstack/react-router";
import { useShowSavedNotice } from "../components/saved-notice";
import { EditBudgetScreen } from "../features/account-book/edit-budget-screen";
import { categoriesQuery } from "../features/categories/category-queries";
import { useCategoryPicker } from "./use-category-picker";
import { useLeave } from "./use-leave";
import { withGroup } from "./with-group";

export const EditBudget = withGroup(function EditBudget({ group }) {
  const params = useParams({ from: "/budgets/$month" });
  const month = parseYearMonth(params.month);
  if (!month) return <Navigate to="/account-book" replace />;
  return <EditMonth key={month} group={group} month={month} />;
});

function EditMonth({ group, month }: { group: Group; month: YearMonth }) {
  const router = useRouter();
  const leave = useLeave("/account-book", undefined, "budget");
  const showSavedNotice = useShowSavedNotice();
  // URLを直接開いていたら、決めた月の予算に移る。
  const firstDay = `${month}-01`;
  return (
    <EditBudgetScreen
      group={group}
      month={month}
      categoriesQuery={useQuery(categoriesQuery(group.id, "expense"))}
      categoryPicker={useCategoryPicker(group)}
      onClose={() => leave(firstDay)}
      onSaved={() =>
        leave(firstDay, () => showSavedNotice(router.history.location.pathname))
      }
    />
  );
}

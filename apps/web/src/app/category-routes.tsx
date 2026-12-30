import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { useShowSavedNotice } from "../components/saved-notice";
import { useReloadAccountBook } from "../features/account-book/use-transaction-mutations";
import { AddCategoryScreen } from "../features/categories/add-category-screen";
import { categorySearch } from "../features/categories/category-kinds";
import { CategoryListScreen } from "../features/categories/category-list-screen";
import { EditCategoryScreen } from "../features/categories/edit-category-screen";
import { useReloadEvents } from "../features/events/use-event-mutations";
import { useFormSheet } from "./use-form-sheet";
import { useLeave } from "./use-leave";
import { withGroup } from "./with-group";

const LIST = "/settings/categories";

function useClose() {
  const leave = useLeave(LIST);
  const showSavedNotice = useShowSavedNotice();
  return {
    onCancel: () => leave(),
    onDeleted: () => leave(),
    onSaved: () => {
      showSavedNotice(LIST);
      leave();
    },
  };
}

const useKind = () => useSearch({ strict: false }).kind ?? "event";

export const Categories = withGroup(function Categories({ group }) {
  const kind = useKind();
  const navigate = useNavigate();
  return (
    <CategoryListScreen
      group={group}
      kind={kind}
      // 戻るボタンで切り替えをたどらないように、履歴は置き換える。
      onKindChange={(kind) =>
        navigate({ to: LIST, search: categorySearch(kind), replace: true })
      }
    />
  );
});

export const AddCategory = withGroup(function AddCategory({ group }) {
  const { onCancel, onSaved } = useClose();
  return (
    <AddCategoryScreen
      group={group}
      kind={useKind()}
      onCancel={onCancel}
      onSaved={onSaved}
    />
  );
});

export const EditCategory = withGroup(function EditCategory({ group }) {
  const { categoryId } = useParams({
    from: "/settings/categories/$categoryId",
  });
  const kind = useKind();
  const reloadEvents = useReloadEvents(group.id);
  const reloadAccountBook = useReloadAccountBook(group.id);
  const sheet = useFormSheet(group);
  return (
    <EditCategoryScreen
      // 種類の違うURLで開いたときは、種類を直したURLで読み直す。
      key={`${kind}:${categoryId}`}
      group={group}
      kind={kind}
      categoryId={categoryId}
      onChange={kind === "event" ? reloadEvents : reloadAccountBook}
      moveSheet={{
        isOpen: sheet.name === "moveTo",
        open: () => sheet.open("moveTo"),
        close: sheet.close,
      }}
      {...useClose()}
    />
  );
});

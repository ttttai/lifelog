import { useParams } from "@tanstack/react-router";
import { AddCategoryScreen } from "../features/categories/add-category-screen";
import { CategoryListScreen } from "../features/categories/category-list-screen";
import { EditCategoryScreen } from "../features/categories/edit-category-screen";
import { useReloadEvents } from "../features/events/use-event-mutations";
import { useShowSavedNotice } from "../features/groups/saved-notice";
import { useLeave } from "./use-leave";
import { withGroup } from "./with-group";

const LIST = "/settings/categories";

function useClose() {
  const leave = useLeave(LIST);
  const showSavedNotice = useShowSavedNotice();
  return {
    onCancel: () => leave(),
    onSaved: () => {
      showSavedNotice(LIST);
      leave();
    },
  };
}

export const Categories = withGroup(function Categories({ group }) {
  return <CategoryListScreen group={group} kind="event" />;
});

export const AddCategory = withGroup(function AddCategory({ group }) {
  return <AddCategoryScreen group={group} kind="event" {...useClose()} />;
});

export const EditCategory = withGroup(function EditCategory({ group }) {
  const { categoryId } = useParams({
    from: "/settings/categories/$categoryId",
  });
  const reloadEvents = useReloadEvents(group.id);
  return (
    <EditCategoryScreen
      key={categoryId}
      group={group}
      kind="event"
      categoryId={categoryId}
      onChange={reloadEvents}
      {...useClose()}
    />
  );
});

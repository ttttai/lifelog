import type { Group } from "@lifelog/contract";
import { CategoryPicker } from "../features/categories/category-picker";
import type { CategoryPickerSlot } from "../features/events/event-form";
import { useFormSheet } from "./use-form-sheet";

/** 予定のフォームで、カテゴリを選ぶ画面。その場で足すこともできる。 */
export function useCategoryPicker(group: Group): CategoryPickerSlot {
  const sheet = useFormSheet();
  const adding = sheet.name === "newCategory";

  return {
    isOpen: adding || sheet.name === "category",
    open: () => sheet.open("category"),
    close: sheet.close,
    render: (props) => (
      <CategoryPicker
        group={group}
        kind="event"
        adding={adding}
        onAdd={() => sheet.open("newCategory")}
        onBack={sheet.back}
        {...props}
      />
    ),
  };
}

import type { Group } from "@lifelog/contract";
import { CategoryPicker } from "../features/categories/category-picker";
import type { CategoryPickerSlot } from "../lib/category-choice";
import { useFormSheet } from "./use-form-sheet";

/** フォームで、カテゴリを選ぶ画面。その場で足すこともできる。 */
export function useCategoryPicker(group: Group): CategoryPickerSlot {
  const sheet = useFormSheet(group);
  const adding = sheet.name === "newCategory";

  return {
    isOpen: adding || sheet.name === "category",
    open: () => sheet.open("category"),
    close: sheet.close,
    render: (props) => (
      <CategoryPicker
        group={group}
        adding={adding}
        onAdd={() => sheet.open("newCategory")}
        onBack={sheet.back}
        {...props}
      />
    ),
  };
}

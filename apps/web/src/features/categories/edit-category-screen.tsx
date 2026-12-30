import type { CategoryKind, Group } from "@lifelog/contract";
import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import { CancelButton, SaveButton } from "../../components/form-header";
import { BackButton, ItemLoading } from "../../components/item-placeholders";
import { Screen } from "../../components/screen";
import { SubHeader } from "../../components/sub-header";
import { hasFailed } from "../../lib/query-client";
import { useEditing } from "../../lib/use-editing";
import { CategoryForm } from "./category-form";
import { categoriesQuery } from "./category-queries";
import { DeleteCategory, type MoveSheet } from "./delete-category";
import { MissingCategory } from "./missing-category";
import { useUpdateCategory } from "./use-category-mutations";

type Props = {
  group: Group;
  kind: CategoryKind;
  categoryId: string;
  /** カテゴリの名前や色を出しているものを読み直すために、変わったかもしれないときに呼ぶ。 */
  onChange: () => void;
  moveSheet: MoveSheet;
  onCancel: () => void;
  onSaved: () => void;
  onDeleted: () => void;
};

export function EditCategoryScreen({
  group,
  kind,
  categoryId,
  onChange,
  moveSheet,
  onCancel,
  onSaved,
  onDeleted,
}: Props) {
  const formId = useId();
  const query = useQuery({
    ...categoriesQuery(group.id, kind),
    select: ({ categories }) =>
      categories.find(({ id }) => id === categoryId) ?? null,
  });
  const update = useUpdateCategory(group.id, kind, categoryId, onChange);
  const { opened, showDeleted, handleSaveError } = useEditing(query);

  // 中身が入れ替わっても見出しは残す。作り直すと、見出しに移したフォーカスが外れる。
  return (
    <Screen className="px-5 pt-1 pb-4">
      <SubHeader
        title="カテゴリを編集"
        leading={
          opened ? (
            <CancelButton onCancel={onCancel} />
          ) : (
            <BackButton onBack={onCancel} />
          )
        }
        action={
          opened && (
            <SaveButton
              form={formId}
              saving={update.isPending || update.isSuccess}
            />
          )
        }
      />
      {opened === undefined && (
        <ItemLoading
          failureMessage="カテゴリを読み込めませんでした"
          failed={hasFailed(query)}
          retrying={query.isFetching}
          onRetry={() => query.refetch()}
        />
      )}
      {opened === null && (
        <MissingCategory group={group} kind={kind} categoryId={categoryId} />
      )}
      {opened && (
        <>
          <CategoryForm
            id={formId}
            kind={kind}
            initialValues={{ name: opened.name, color: opened.color }}
            onSave={(draft, onError) =>
              update.mutate(draft, {
                onSuccess: () => onSaved(),
                onError: (error) => handleSaveError(error, onError),
              })
            }
          />
          <DeleteCategory
            group={group}
            category={opened}
            sheet={moveSheet}
            onChange={onChange}
            onDeleted={onDeleted}
            onMissing={showDeleted}
          />
        </>
      )}
    </Screen>
  );
}

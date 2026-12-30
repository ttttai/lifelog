import type { CategoryKind, Group } from "@lifelog/contract";
import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import { CancelButton, SaveButton } from "../../components/form-header";
import { ItemLoading } from "../../components/item-placeholders";
import { Screen } from "../../components/screen";
import { SubHeader } from "../../components/sub-header";
import { hasFailed } from "../../lib/query-client";
import { CategoryForm } from "./category-form";
import { newValues } from "./category-form-values";
import { categoriesQuery } from "./category-queries";
import { useCreateCategory } from "./use-category-mutations";

type Props = {
  group: Group;
  kind: CategoryKind;
  onCancel: () => void;
  onSaved: () => void;
};

export function AddCategoryScreen({ group, kind, onCancel, onSaved }: Props) {
  const formId = useId();
  const query = useQuery(categoriesQuery(group.id, kind));
  const create = useCreateCategory(group.id, kind);

  return (
    <Screen className="px-5 pt-1">
      <SubHeader
        title="カテゴリを追加"
        leading={<CancelButton onCancel={onCancel} />}
        action={
          query.data && (
            <SaveButton
              form={formId}
              saving={create.isPending || create.isSuccess}
            />
          )
        }
      />
      {query.data ? (
        <CategoryForm
          id={formId}
          kind={kind}
          initialValues={newValues(query.data.categories)}
          onSave={(draft, onError) =>
            create.mutate(draft, { onSuccess: () => onSaved(), onError })
          }
        />
      ) : (
        // 使っていない色を選んでおくために、一覧を待つ。
        <ItemLoading
          failureMessage="カテゴリを読み込めませんでした"
          failed={hasFailed(query)}
          retrying={query.isFetching}
          onRetry={() => query.refetch()}
        />
      )}
    </Screen>
  );
}

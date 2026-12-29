import type { Group, Todo } from "@lifelog/contract";
import { Link } from "@tanstack/react-router";
import { useId, useRef } from "react";
import { ConflictDialog } from "../../components/conflict-dialog";
import { DeleteAction } from "../../components/delete-action";
import { CancelButton, SaveButton } from "../../components/form-header";
import {
  BackButton,
  ItemDeleted,
  ItemLoading,
} from "../../components/item-placeholders";
import { Screen } from "../../components/screen";
import { SubHeader } from "../../components/sub-header";
import { isNotFound } from "../../lib/api-client";
import { hasFailed } from "../../lib/query-client";
import { useEditing } from "../../lib/use-editing";
import { type EventPickerSlot, TodoForm } from "./todo-form";
import { editValues } from "./todo-form-values";
import { useDeleteTodo, useUpdateTodo } from "./use-todo-mutations";
import { useTodo } from "./use-todos";

type Props = {
  group: Group;
  todoId: string;
  eventPicker: EventPickerSlot;
  onClose: () => void;
  onSaved: (todo: Todo) => void;
};

export function EditTodoScreen({
  group,
  todoId,
  eventPicker,
  onClose,
  onSaved,
}: Props) {
  const formId = useId();
  const query = useTodo(group.id, todoId);
  const update = useUpdateTodo(group.id, todoId);
  const remove = useDeleteTodo(group.id, todoId);
  const { opened, conflict, showDeleted, handleSaveError } = useEditing(query);
  const saveButton = useRef<HTMLButtonElement>(null);

  // 中身が入れ替わっても見出しは残す。作り直すと、見出しに移したフォーカスが外れる。
  return (
    <Screen className="px-5 pt-1 pb-4">
      <SubHeader
        title="Todoを編集"
        leading={
          opened ? (
            <CancelButton onCancel={onClose} />
          ) : (
            <BackButton onBack={onClose} />
          )
        }
        action={
          opened && (
            <SaveButton
              ref={saveButton}
              form={formId}
              saving={update.isPending || update.isSuccess}
            />
          )
        }
      />
      {opened === undefined && (
        <ItemLoading
          failureMessage="Todoを読み込めませんでした"
          failed={hasFailed(query)}
          retrying={query.isFetching}
          onRetry={() => query.refetch()}
        />
      )}
      {opened === null && (
        <ItemDeleted message="このTodoは削除されています">
          <Link to="/todos" replace className="text-link underline">
            Todoの一覧へ戻る
          </Link>
        </ItemDeleted>
      )}
      {opened && (
        <>
          <TodoForm
            // 最新を読み込んだら、入力を置き換える。
            key={opened.version}
            id={formId}
            group={group}
            initialValues={editValues(opened)}
            eventPicker={eventPicker}
            onSave={(draft, onError) =>
              update.mutate(
                { ...draft, version: opened.version },
                {
                  onSuccess: (todo) => onSaved(todo),
                  onError: (error) => handleSaveError(error, onError),
                },
              )
            }
          />
          <DeleteAction
            label="Todoを削除"
            name={opened.title}
            pending={remove.isPending || remove.isSuccess}
            failed={remove.isError}
            onDelete={(onError) =>
              remove.mutate(undefined, {
                onSuccess: () => onClose(),
                onError: (error) => {
                  if (isNotFound(error)) showDeleted();
                  else onError();
                },
              })
            }
            onReset={remove.reset}
          />
        </>
      )}
      {conflict && (
        <ConflictDialog conflict={conflict} saveButton={saveButton} />
      )}
    </Screen>
  );
}

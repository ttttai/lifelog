import {
  type Event,
  type Group,
  hourInJapan,
  type LocalDate,
} from "@lifelog/contract";
import { useId, useRef, useState } from "react";
import { Screen } from "../../components/screen";
import { SubHeader } from "../../components/sub-header";
import { ConfirmDialog } from "../../components/ui/confirm-dialog";
import { ApiError, isNotFound } from "../../lib/api-client";
import { focusHeading } from "../../lib/focus-heading";
import { hasFailed } from "../../lib/query-client";
import { CancelButton, EventForm, SaveButton } from "./event-form";
import { editValues } from "./event-form-values";
import { BackButton, EventDeleted, EventLoading } from "./event-placeholders";
import { useUpdateEvent } from "./use-event-mutations";
import { useEvent } from "./use-events";

type Props = {
  group: Group;
  eventId: string;
  /** 予定の日付がわかっていれば渡す。 */
  onClose: (startDate?: LocalDate) => void;
};

export function EditEventScreen({ group, eventId, onClose }: Props) {
  const formId = useId();
  const query = useEvent(group.id, eventId);
  const update = useUpdateEvent(group.id, eventId);
  // 入力欄の元にした内容。裏で読み直しても、入力と、上書きを防ぐversionは変えない。
  // 削除されていればnull。
  const [opened, setOpened] = useState<Event | null>();
  // 前に読んだものではなく、この画面で読み直したものから始める。
  if (
    opened === undefined &&
    query.data !== undefined &&
    query.isFetchedAfterMount &&
    !query.isError
  ) {
    setOpened(query.data);
  }
  const [conflict, setConflict] = useState(false);
  const [reload, setReload] = useState<"loading" | "failed">();
  // 読み込んでいる間に編集へ戻ったら、後から届いた内容は使わない。
  const reloadCount = useRef(0);
  const saveButton = useRef<HTMLButtonElement>(null);

  const loadLatest = async () => {
    reloadCount.current += 1;
    const count = reloadCount.current;
    setReload("loading");
    const { data, isError } = await query.refetch();
    if (count !== reloadCount.current) return;
    setReload(isError ? "failed" : undefined);
    if (isError || data === undefined) return;
    setOpened(data);
    setConflict(false);
  };

  // 中身が入れ替わっても見出しは残す。作り直すと、見出しに移したフォーカスが外れる。
  return (
    <Screen className="px-5 pt-1">
      <SubHeader
        title="予定を編集"
        leading={
          opened ? (
            <CancelButton onCancel={() => onClose(opened.startDate)} />
          ) : (
            <BackButton onBack={() => onClose(query.data?.startDate)} />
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
        <EventLoading
          failed={hasFailed(query)}
          retrying={query.isFetching}
          onRetry={() => query.refetch()}
        />
      )}
      {opened === null && <EventDeleted />}
      {opened && (
        <EventForm
          // 最新を読み込んだら、入力を置き換える。
          key={opened.version}
          id={formId}
          group={group}
          initialValues={editValues(opened, hourInJapan(new Date()))}
          onSave={(draft, onError) =>
            update.mutate(
              { ...draft, version: opened.version },
              {
                onSuccess: ({ startDate }) => onClose(startDate),
                onError: (error) => {
                  if (isNotFound(error)) {
                    setOpened(null);
                    // 押したボタンは消える。
                    focusHeading();
                  } else if (
                    error instanceof ApiError &&
                    error.code === "version_conflict"
                  ) {
                    setConflict(true);
                    onError();
                  } else {
                    onError(error);
                  }
                },
              },
            )
          }
        />
      )}
      {conflict && (
        <ConfirmDialog
          title="ほかの人が先に変更しました"
          description="保存せずに止めました。最新の内容を読み込むと、いま入力した内容は消えます。"
          cancelLabel="編集に戻る"
          actionLabel="最新を読み込む"
          pending={reload === "loading"}
          interruptible
          error={
            reload === "failed"
              ? "読み込めませんでした。もう一度お試しください"
              : undefined
          }
          onCancel={() => {
            reloadCount.current += 1;
            setConflict(false);
            setReload(undefined);
          }}
          onAction={loadLatest}
          onReturnFocus={() => {
            // 削除されていれば、保存のボタンはない。
            if (saveButton.current) saveButton.current.focus();
            else focusHeading();
          }}
        />
      )}
    </Screen>
  );
}

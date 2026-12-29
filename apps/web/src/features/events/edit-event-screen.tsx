import type { Event, Group, LocalDate } from "@lifelog/contract";
import { useRef, useState } from "react";
import { ConfirmDialog } from "../../components/ui/confirm-dialog";
import { ApiError } from "../../lib/api-client";
import { EventForm } from "./event-form";
import { editValues } from "./event-form-values";
import { EventDeleted, EventLoading } from "./event-placeholders";
import { useUpdateEvent } from "./use-event-mutations";
import { useEvent } from "./use-events";

const TITLE = "予定を編集";

type Props = {
  group: Group;
  eventId: string;
  /** 予定の日付がわかっていれば渡す。 */
  onClose: (startDate?: LocalDate) => void;
};

export function EditEventScreen({ group, eventId, onClose }: Props) {
  const query = useEvent(group.id, eventId);
  const update = useUpdateEvent(group.id, eventId);
  // 入力欄の元にした内容。裏で読み直しても、入力と、上書きを防ぐversionは変えない。
  const [opened, setOpened] = useState<Event>();
  // 前に読んだものではなく、この画面で読み直したものから始める。
  if (!opened && query.data && query.isFetchedAfterMount && !query.isError) {
    setOpened(query.data);
  }
  const [conflict, setConflict] = useState(false);
  const [reload, setReload] = useState<"loading" | "failed">();
  const saveButton = useRef<HTMLButtonElement>(null);

  if (query.data === null) {
    return <EventDeleted title={TITLE} onBack={() => onClose()} />;
  }
  if (!opened) {
    return (
      <EventLoading
        title={TITLE}
        onBack={() => onClose(query.data?.startDate)}
        failed={query.isError}
        onRetry={() => query.refetch()}
      />
    );
  }

  const loadLatest = async () => {
    setReload("loading");
    const { data, isError } = await query.refetch();
    setReload(isError ? "failed" : undefined);
    if (isError || !data) return;
    setOpened(data);
    setConflict(false);
  };

  return (
    <>
      <EventForm
        // 最新を読み込んだら、入力を置き換える。
        key={opened.version}
        title={TITLE}
        group={group}
        initialValues={editValues(opened, new Date().getHours())}
        saving={update.isPending || update.isSuccess}
        onSave={(draft, onError) =>
          update.mutate(
            { ...draft, version: opened.version },
            {
              onSuccess: ({ startDate }) => onClose(startDate),
              onError: (error) => {
                if (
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
        onCancel={() => onClose(opened.startDate)}
        saveButtonRef={saveButton}
      />
      {conflict && (
        <ConfirmDialog
          title="ほかの人が先に変更しました"
          description="保存せずに止めました。最新の内容を読み込むと、いま入力した内容は消えます。"
          cancelLabel="編集に戻る"
          actionLabel="最新を読み込む"
          pending={reload === "loading"}
          error={
            reload === "failed"
              ? "読み込めませんでした。もう一度お試しください"
              : undefined
          }
          onCancel={() => {
            setConflict(false);
            setReload(undefined);
          }}
          onAction={loadLatest}
          onReturnFocus={() => saveButton.current?.focus()}
        />
      )}
    </>
  );
}

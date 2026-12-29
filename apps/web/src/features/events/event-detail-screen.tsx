import type { Event, Group, LocalDate } from "@lifelog/contract";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useRef, useState } from "react";
import { Screen } from "../../components/screen";
import { headerActionClass, SubHeader } from "../../components/sub-header";
import { ConfirmDialog } from "../../components/ui/confirm-dialog";
import { cn } from "../../lib/cn";
import { focusHeading } from "../../lib/focus-heading";
import { ownerOf } from "../../lib/member-owner";
import { hasFailed } from "../../lib/query-client";
import { BackButton, EventDeleted, EventLoading } from "./event-placeholders";
import { fullPeriodLabel } from "./period-label";
import { recurrenceLabel } from "./recurrence-label";
import { barClasses } from "./tone-classes";
import { useDeleteEvent } from "./use-event-mutations";
import { useEvent } from "./use-events";

type Props = {
  group: Group;
  eventId: string;
  today: LocalDate;
  /** 予定の日付がわかっていれば渡す。 */
  onClose: (startDate?: LocalDate) => void;
};

export function EventDetailScreen({ group, eventId, today, onClose }: Props) {
  const query = useEvent(group.id, eventId);
  const remove = useDeleteEvent(group.id);
  const [confirming, setConfirming] = useState(false);
  // isPendingは描き直すまで変わらないので、続けて押された分はここで防ぐ。
  const deleting = useRef(false);
  const deleteButton = useRef<HTMLButtonElement>(null);
  // 削除してから画面を離れるまでの間は、削除した予定を出したままにする。
  const event: Event | null | undefined =
    remove.isPending || remove.isSuccess ? remove.variables : query.data;

  // 中身が入れ替わっても見出しは残す。作り直すと、見出しに移したフォーカスが外れる。
  return (
    <Screen className="px-5 pt-1 pb-4">
      <SubHeader
        title="予定"
        leading={<BackButton onBack={() => onClose(event?.startDate)} />}
        action={
          event && (
            <Link
              to="/events/$eventId/edit"
              params={{ eventId }}
              className={headerActionClass}
            >
              編集
            </Link>
          )
        }
      />
      {event === undefined && (
        <EventLoading
          failed={hasFailed(query)}
          retrying={query.isFetching}
          onRetry={() => query.refetch()}
        />
      )}
      {event === null && <EventDeleted />}
      {event && (
        <>
          <EventContent event={event} members={group.members} today={today} />
          <div className="mt-auto flex justify-center pt-8">
            <button
              ref={deleteButton}
              type="button"
              onClick={() => setConfirming(true)}
              className="min-h-11 cursor-pointer px-4 text-sm font-medium text-danger"
            >
              予定を削除
            </button>
          </div>
        </>
      )}
      {event && confirming && (
        <ConfirmDialog
          title={`「${event.title}」を削除しますか？`}
          description={
            event.recurrence === "none"
              ? undefined
              : "繰り返しの予定は、すべての回が消えます。"
          }
          cancelLabel="キャンセル"
          actionLabel="削除する"
          danger
          pending={remove.isPending || remove.isSuccess}
          error={
            remove.isError
              ? "削除できませんでした。もう一度お試しください"
              : undefined
          }
          onCancel={() => {
            setConfirming(false);
            remove.reset();
          }}
          onAction={() => {
            if (deleting.current) return;
            deleting.current = true;
            remove.mutate(event, {
              onSuccess: () => onClose(event.startDate),
              onError: () => {
                deleting.current = false;
              },
            });
          }}
          onReturnFocus={() => {
            // 相手が先に削除していれば、削除のボタンはない。
            if (deleteButton.current) deleteButton.current.focus();
            else focusHeading();
          }}
        />
      )}
    </Screen>
  );
}

function EventContent({
  event,
  members,
  today,
}: {
  event: Event;
  members: Group["members"];
  today: LocalDate;
}) {
  const { tone, name } = ownerOf(event.memberId, members);
  return (
    <>
      <div className="mt-5 flex gap-[11px]">
        <span
          className={cn(
            "my-0.5 w-[5px] shrink-0 rounded-[2.5px]",
            barClasses[tone],
          )}
        />
        <div className="min-w-0 flex-1">
          <h2 className="text-[22px]/[33px] font-bold wrap-anywhere">
            {event.title}
          </h2>
          <p className="mt-0.5 pb-1 text-sm text-sub">
            {fullPeriodLabel(event, today)}
          </p>
        </div>
      </div>
      <dl className="mt-3.5 text-sm">
        <Row label="誰の予定">{name ?? "–"}</Row>
        <Row label="繰り返し">{recurrenceLabel(event)}</Row>
        {event.location && <Row label="場所">{event.location}</Row>}
        {event.note && <Row label="メモ">{event.note}</Row>}
      </dl>
    </>
  );
}

// 1行に収まらない内容は、左にそろえて折り返す。
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-[52px] justify-between gap-6 border-b border-line py-[15px]">
      <dt className="shrink-0 text-sub">{label}</dt>
      <dd className="min-w-0 font-medium whitespace-pre-wrap wrap-anywhere">
        {children}
      </dd>
    </div>
  );
}

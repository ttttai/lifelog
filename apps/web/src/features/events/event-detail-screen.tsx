import type { Event, Group, LocalDate } from "@lifelog/contract";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { CategoryLabel } from "../../components/category-label";
import { DeleteAction } from "../../components/delete-action";
import { BackButton, ItemLoading } from "../../components/item-placeholders";
import { Screen } from "../../components/screen";
import { headerActionClass, SubHeader } from "../../components/sub-header";
import { cn } from "../../lib/cn";
import { eventColor } from "../../lib/event-color";
import { ownerName } from "../../lib/member-owner";
import { hasFailed } from "../../lib/query-client";
import { EventDeleted } from "./event-deleted";
import { fullPeriodLabel } from "./period-label";
import { recurrenceLabel } from "./recurrence-label";
import { useDeleteEvent } from "./use-event-mutations";
import { useEvent } from "./use-events";

type Props = {
  group: Group;
  eventId: string;
  today: LocalDate;
  /** 紐づくTodoの一覧。 */
  todos: ReactNode;
  /** 画面の下に出す知らせ。 */
  notice: ReactNode;
  /** 紐づくTodoの数。わからなければ省略する。 */
  todoCount?: number;
  /** 紐づくTodoを読み直すために、予定が変わったかもしれないときに呼ぶ。 */
  onChange: () => void;
  /** 予定の日付がわかっていれば渡す。 */
  onClose: (startDate?: LocalDate) => void;
};

export function EventDetailScreen({
  group,
  eventId,
  today,
  todos,
  notice,
  todoCount,
  onChange,
  onClose,
}: Props) {
  const query = useEvent(group.id, eventId);
  const remove = useDeleteEvent(group.id, onChange);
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
        <ItemLoading
          failureMessage="予定を読み込めませんでした"
          failed={hasFailed(query)}
          retrying={query.isFetching}
          onRetry={() => query.refetch()}
        />
      )}
      {event === null && <EventDeleted />}
      {event && (
        <>
          <EventContent event={event} members={group.members} today={today} />
          {todos}
          <DeleteAction
            label="予定を削除"
            name={event.title}
            description={deleteDescription(event, todoCount)}
            pending={remove.isPending || remove.isSuccess}
            failed={remove.isError}
            onDelete={(onError) =>
              remove.mutate(event, {
                onSuccess: () => onClose(event.startDate),
                onError,
              })
            }
            onReset={remove.reset}
          />
          {notice}
        </>
      )}
    </Screen>
  );
}

function deleteDescription({ recurrence }: Event, todoCount?: number) {
  return [
    todoCount !== 0 &&
      `紐づくTodo${todoCount === undefined ? "" : `${todoCount}件`}は残り、紐づけだけが外れます。`,
    recurrence !== "none" && "繰り返しの予定は、すべての回が消えます。",
  ]
    .filter(Boolean)
    .join("\n");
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
  return (
    <>
      <div className="mt-5 flex gap-[11px]">
        <span
          className={cn(
            "my-0.5 w-[5px] shrink-0 rounded-[2.5px]",
            eventColor(event.category).dot,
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
        <Row label="誰の予定">{ownerName(event.memberId, members) ?? "–"}</Row>
        <Row label="カテゴリ">
          <CategoryLabel category={event.category} />
        </Row>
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

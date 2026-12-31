import type { Group } from "@lifelog/contract";
import { useState } from "react";
import { LoadError } from "../../components/load-error";
import { Loading } from "../../components/loading";
import { Screen } from "../../components/screen";
import { BackLink, SubHeader } from "../../components/sub-header";
import { hasFailed } from "../../lib/query-client";
import { ConnectLine } from "./connect-line";
import { ConnectedLine } from "./connected-line";
import { useLineStatus } from "./use-line";

export function LineScreen({ group }: { group: Group }) {
  const [waiting, setWaiting] = useState(false);
  const line = useLineStatus(group.id, { waiting });
  if (!line.data) {
    return hasFailed(line) ? (
      <LoadError onRetry={() => line.refetch()} />
    ) : (
      <Loading />
    );
  }
  const { status } = line.data;
  return (
    <Screen className="px-5 pt-1">
      <SubHeader title="LINE通知" leading={<BackLink to="/settings" />} />
      <p className="mt-4 text-sm">
        毎週日曜の21時に今週の支出と来週の予定を、毎朝7時に今日の予定と締切のTodoを、LINEのグループに送ります。
      </p>
      {status === "connected" && <ConnectedLine groupId={group.id} />}
      {status === "disconnected" && (
        <ConnectLine groupId={group.id} onIssued={() => setWaiting(true)} />
      )}
      {status === "unavailable" && (
        <p className="mt-6 text-sm text-sub">
          LINEの準備がまだ終わっていないため、使えません。
        </p>
      )}
    </Screen>
  );
}

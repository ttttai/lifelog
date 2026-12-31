import type { Group } from "@lifelog/contract";
import { SettingRow } from "../features/groups/setting-row";
import { useLineStatus } from "../features/line/use-line";

/** サーバーにLINEの設定がなければ、何も出さない。 */
export function LineSetting({ group }: { group: Group }) {
  const status = useLineStatus(group.id).data?.status;
  if (status === undefined || status === "unavailable") return null;
  return (
    <SettingRow
      to="/settings/line"
      label="LINE通知"
      value={status === "connected" ? "つながっています" : "つながっていません"}
    />
  );
}

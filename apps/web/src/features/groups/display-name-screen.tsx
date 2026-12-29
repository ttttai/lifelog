import { type Group, renameMemberRequestSchema } from "@lifelog/contract";
import { NameFormScreen } from "./name-form-screen";

export function DisplayNameScreen({ group }: { group: Group }) {
  const mine = group.members.find((member) => member.id === group.myMemberId);
  return (
    <NameFormScreen
      title="表示名"
      note="カレンダーなどの切り替えに出る名前です。相手の画面にも反映されます。"
      field="displayName"
      initialValue={mine?.displayName ?? ""}
      path={`/api/groups/${group.id}/members/me`}
      schema={renameMemberRequestSchema}
      parentPath="/settings"
    />
  );
}

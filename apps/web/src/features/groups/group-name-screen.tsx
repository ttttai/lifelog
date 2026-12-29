import { type Group, renameGroupRequestSchema } from "@lifelog/contract";
import { NameFormScreen } from "./name-form-screen";

export function GroupNameScreen({ group }: { group: Group }) {
  return (
    <NameFormScreen
      title="グループ名"
      field="name"
      initialValue={group.name}
      path={`/api/groups/${group.id}`}
      schema={renameGroupRequestSchema}
      parentPath="/settings/members"
    />
  );
}

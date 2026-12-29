import { type Group, MAX_GROUP_MEMBERS } from "@lifelog/contract";
import type { ReactNode } from "react";
import { Screen } from "../../components/screen";
import { BackLink, SubHeader } from "../../components/sub-header";
import { InvitationSection } from "./invitation-section";
import { SettingRow } from "./setting-row";

export function MembersScreen({
  group,
  notice,
}: {
  group: Group;
  notice: ReactNode;
}) {
  return (
    <Screen className="px-5 pt-1">
      <SubHeader title="メンバーと招待" leading={<BackLink to="/settings" />} />
      <div>
        <SettingRow
          className="min-h-[52px]"
          to="/settings/group-name"
          label="グループ名"
          labelClassName="text-sm text-sub"
          valueClassName="text-sm font-medium"
          value={group.name}
        />
      </div>
      <h2 className="mt-5 text-xs font-bold text-sub">メンバー</h2>
      <ul className="mt-1">
        {group.members.map((member) => (
          <li
            key={member.id}
            className="flex min-h-[52px] items-center gap-3 border-b border-line text-sm"
          >
            <span className="min-w-0 flex-1 truncate text-sub">
              {member.displayName}
            </span>
            <span className="shrink-0 font-medium">
              {member.id === group.myMemberId ? "自分" : "参加済み"}
            </span>
          </li>
        ))}
      </ul>
      {group.members.length < MAX_GROUP_MEMBERS && (
        <InvitationSection groupId={group.id} />
      )}
      <p className="mt-5 text-xs text-sub">
        グループに入れるのは{MAX_GROUP_MEMBERS}人までです。
      </p>
      {notice}
    </Screen>
  );
}

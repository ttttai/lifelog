import type { InvitationState, MemberColor } from "@lifelog/domain";
import type { GroupAccess } from "../../../shared/application/group-access";

export interface InvitationRepository {
  // 未使用のリンクを無効にして1件足す。グループに空きがなければ、何もせずfalseを返す。
  replace(
    access: GroupAccess,
    input: { tokenHash: string; expiresAt: Date; now: Date },
  ): Promise<boolean>;
  find(tokenHash: string): Promise<
    | (InvitationState & {
        groupName: string;
        groupId: string;
        inviterName: string;
        memberCount: number;
      })
    | undefined
  >;
  // まだ所属がないのでGroupAccessを取らない。
  // リンクが有効で、空きがあり、本人がどこにも入っていないときだけ参加してtrueを返す。
  join(input: {
    tokenHash: string;
    userId: string;
    displayName: string;
    color: MemberColor;
    now: Date;
  }): Promise<boolean>;
}

export interface InvitationTokens {
  issue(): Promise<{ token: string; tokenHash: string }>;
  // 形式が違う文字列は、どのリンクでもないのでundefinedを返す。
  hash(token: string): Promise<string | undefined>;
}

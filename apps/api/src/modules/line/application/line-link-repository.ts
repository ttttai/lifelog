import type { GroupAccess } from "../../../shared/application/group-access";

export type LineLink = {
  groupId: string;
  /** 合言葉を出した人。 */
  userId: string;
  lineGroupId: string;
  appUrl: string;
};

export interface LineLinkRepository {
  /** つながっていなければundefined。 */
  find(access: GroupAccess): Promise<LineLink | undefined>;
  // 前の合言葉は使えなくなる。つながっているLINEのグループは変えない。
  saveCode(
    access: GroupAccess,
    code: { codeHash: string; expiresAt: Date; appUrl: string },
  ): Promise<void>;
  delete(access: GroupAccess): Promise<void>;

  // ここから下は、LINEと定期実行から呼ぶ。ログインした人がいないので、GroupAccessを取らない。

  // 合言葉が使えなければ、何も変えずにfalseを返す。
  // LINEのグループがほかのグループとつながっていれば、そちらを外す。
  connect(input: {
    codeHash: string;
    lineGroupId: string;
    now: Date;
  }): Promise<boolean>;
  deleteByLineGroup(lineGroupId: string): Promise<void>;
  listConnected(): Promise<LineLink[]>;
}

export interface LineCodes {
  issue(): Promise<{ code: string; codeHash: string }>;
  // 合言葉の形でなければundefinedを返す。
  hash(text: string): Promise<string | undefined>;
}

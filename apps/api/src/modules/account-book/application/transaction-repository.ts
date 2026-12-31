import type {
  LocalDate,
  RecordSearchQuery,
  Share,
  Transaction,
  TransactionDraft,
} from "@lifelog/contract";
import type { GroupAccess } from "../../../shared/application/group-access";

export interface TransactionRepository {
  // 日付の順に返す。同じ日は支出、収入の順で、その中は作った順。
  list(
    access: GroupAccess,
    range: { from: LocalDate; to: LocalDate },
  ): Promise<Transaction[]>;
  // メモかカテゴリの名前に言葉があるものを、listと同じ順で返す。
  search(access: GroupAccess, query: RecordSearchQuery): Promise<Transaction[]>;
  find(
    access: GroupAccess,
    transactionId: string,
  ): Promise<Transaction | undefined>;
  // 参加した順に返す。
  listMemberIds(access: GroupAccess): Promise<string[]>;
  // idが使われているか、受け取った人がグループにいないか、カテゴリを選べなければ、
  // 何も作らずにundefinedを返す。
  create(
    access: GroupAccess,
    transactionId: string,
    draft: TransactionDraft,
    shares: Share[],
  ): Promise<Transaction | undefined>;
  // ほかのグループが、このidを使っているか。
  isIdTaken(access: GroupAccess, transactionId: string): Promise<boolean>;
  // versionが違うか、受け取った人がグループにいないか、カテゴリを選べなければ、負担額も
  // 含めて何も変えずにundefinedを返す。もともと付いているカテゴリは、非表示でも選べる。
  // draftのkindは、保存済みの種類と同じであること。
  update(
    access: GroupAccess,
    transactionId: string,
    version: number,
    draft: TransactionDraft,
    shares: Share[],
  ): Promise<Transaction | undefined>;
  // 負担額も消す。
  delete(access: GroupAccess, transactionId: string): Promise<boolean>;
  // グループにいないメンバーや、新しく選べないカテゴリを指定した項目をtrueにする。
  findInvalidReferences(
    access: GroupAccess,
    references: {
      kind: TransactionDraft["kind"];
      // どちらも、nullなら確かめない。
      memberId: string | null;
      categoryId: string | null;
    },
  ): Promise<{ member: boolean; category: boolean }>;
}

import type { FixedCost, RevisionContent, YearMonth } from "@lifelog/domain";
import type { GroupAccess } from "../../../shared/application/group-access";

export interface FixedCostRepository {
  // 名前の順に返す。終わったものも含む。
  list(access: GroupAccess): Promise<FixedCost[]>;
  find(
    access: GroupAccess,
    fixedCostId: string,
  ): Promise<FixedCost | undefined>;
  // idが使われているか、メンバーがグループにいないか、カテゴリを選べなければ、
  // 何も作らずにundefinedを返す。
  create(
    access: GroupAccess,
    fixedCostId: string,
    draft: { name: string; revision: RevisionContent },
  ): Promise<FixedCost | undefined>;
  // ほかのグループが、このidを使っているか。
  isIdTaken(access: GroupAccess, fixedCostId: string): Promise<boolean>;
  // versionが違うか、メンバーがグループにいないか、カテゴリを選べなければ、何も変えずに
  // undefinedを返す。
  update(
    access: GroupAccess,
    fixedCostId: string,
    version: number,
    change: {
      name: string;
      // その月から先の変更を消して、これを入れる。nullなら履歴を変えない。
      revision: RevisionContent | null;
      // versionのときの内容にもともと付いているカテゴリなら、trueにする。
      // 非表示でも保存できる。
      keepsCategory: boolean;
      // trueなら、その月より前の履歴も消す。
      replacesAll?: boolean;
    },
  ): Promise<FixedCost | undefined>;
  // versionが違えば、何も変えずにundefinedを返す。
  setEndMonth(
    access: GroupAccess,
    fixedCostId: string,
    version: number,
    endMonth: YearMonth | null,
  ): Promise<FixedCost | undefined>;
  // 変更の履歴と負担額も消す。
  delete(access: GroupAccess, fixedCostId: string): Promise<boolean>;
}

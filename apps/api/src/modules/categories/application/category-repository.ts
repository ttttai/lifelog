import type {
  Category,
  CategoryDraft,
  CategoryKind,
  CategoryUsage,
  LocalDate,
  TransactionKind,
} from "@lifelog/contract";
import type { GroupAccess } from "../../../shared/application/group-access";

export interface CategoryRepository {
  // 並び順に、非表示のものも含めて返す。
  list(access: GroupAccess, kind: CategoryKind): Promise<Category[]>;
  find(access: GroupAccess, categoryId: string): Promise<Category | undefined>;
  // 一番後ろに入れる。件数が上限なら、何も作らずにundefinedを返す。
  create(
    access: GroupAccess,
    draft: CategoryDraft & { kind: CategoryKind },
  ): Promise<Category | undefined>;
  update(
    access: GroupAccess,
    categoryId: string,
    draft: CategoryDraft,
  ): Promise<Category | undefined>;
  // すでに非表示なら、非表示にした日時を変えない。
  setHidden(
    access: GroupAccess,
    categoryId: string,
    hidden: boolean,
  ): Promise<Category | undefined>;
  // categoryIdsが今あるすべてと一致しなければ、何も変えずにundefinedを返す。
  reorder(
    access: GroupAccess,
    kind: CategoryKind,
    categoryIds: string[],
  ): Promise<Category[] | undefined>;
  // 期間の両端の日を含めて、支出か収入の記録を数える。使っていないカテゴリは入らない。
  countUsesByCategory(
    access: GroupAccess,
    kind: TransactionKind,
    period: { from: LocalDate; to: LocalDate },
  ): Promise<Map<string, number>>;
  countUses(
    access: GroupAccess,
    categoryId: string,
  ): Promise<CategoryUsage | undefined>;
  // 使っている記録をmoveToに移してから消す。nullはカテゴリなしで、予定だけが移せる。
  // 使っている記録が残るなら、何も変えずにin_useを返す。
  delete(
    access: GroupAccess,
    categoryId: string,
    moveTo: string | null | undefined,
  ): Promise<"deleted" | "in_use" | "not_found">;
}

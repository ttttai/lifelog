import {
  type Share,
  type SplitMethod,
  splitFrom,
  type Transaction,
  type TransactionDraft,
  type TransactionKind,
} from "@lifelog/contract";
import {
  and,
  asc,
  between,
  eq,
  exists,
  inArray,
  notExists,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { Clock } from "../../../shared/application/clock";
import {
  memberInGroup,
  selectableCategory,
} from "../../../shared/infrastructure/group-references";
import { withDbErrorLog } from "../../../shared/infrastructure/log-db-error";
import {
  isIdInOtherGroup,
  recordWithId,
} from "../../../shared/infrastructure/record-id";
import {
  categories,
  memberships,
  transactionShares,
  transactions,
} from "../../../shared/infrastructure/schema";
import {
  anyIncludes,
  isOneOf,
} from "../../../shared/infrastructure/search-conditions";
import type { TransactionRepository } from "../application/transaction-repository";

const FAILED = "支出と収入の読み書きに失敗しました";

const columns = {
  id: transactions.id,
  kind: transactions.kind,
  amount: transactions.amount,
  date: transactions.date,
  categoryId: transactions.categoryId,
  memberId: transactions.memberId,
  splitMethod: transactions.splitMethod,
  note: transactions.note,
  version: transactions.version,
  // batchの結果は列の名前で取り出す。支出と収入には、nameもcolorもない。
  category: { name: categories.name, color: categories.color },
};

type Row = Omit<Transaction, "kind" | "shares"> & {
  kind: TransactionKind;
  memberId: string | null;
  splitMethod: SplitMethod | null;
};
type ShareRow = Share & { transactionId: string };

function toTransactions(rows: Row[], shareRows: ShareRow[]): Transaction[] {
  const sharesById = Map.groupBy(shareRows, (row) => row.transactionId);
  return rows.map(({ kind, memberId, splitMethod, ...common }) => {
    // DBの制約で、支出には分け方だけが、収入には受け取った人だけがある。
    if (memberId !== null) {
      return { ...common, kind: "income", memberId, shares: [] };
    }
    if (splitMethod === null) throw new Error("支出に分け方がありません");
    const shares = (sharesById.get(common.id) ?? []).map(
      ({ memberId, amount }) => ({ memberId, amount }),
    );
    return {
      ...common,
      kind: "expense",
      split: splitFrom(splitMethod, shares),
      shares,
    };
  });
}

export function createD1TransactionRepository(
  db: D1Database,
  deps: { clock: Clock },
): TransactionRepository {
  const orm = drizzle(db);
  const byId = (groupId: string, transactionId: string) =>
    and(eq(transactions.groupId, groupId), eq(transactions.id, transactionId));

  const select = (where: SQL | undefined) =>
    orm
      .select(columns)
      .from(transactions)
      .innerJoin(
        categories,
        and(
          eq(categories.groupId, transactions.groupId),
          eq(categories.id, transactions.categoryId),
        ),
      )
      .where(where)
      .orderBy(
        asc(transactions.date),
        // 文字の順で、expenseがincomeより先になる。
        asc(transactions.kind),
        asc(transactions.createdAt),
        asc(transactions.id),
      );
  const selectShares = (where: SQL | undefined) =>
    orm
      .select({
        transactionId: transactionShares.transactionId,
        memberId: transactionShares.memberId,
        amount: transactionShares.amount,
      })
      .from(transactionShares)
      .innerJoin(
        transactions,
        and(
          eq(transactions.groupId, transactionShares.groupId),
          eq(transactions.id, transactionShares.transactionId),
        ),
      )
      .innerJoin(
        memberships,
        and(
          eq(memberships.groupId, transactionShares.groupId),
          eq(memberships.id, transactionShares.memberId),
        ),
      )
      .where(where)
      .orderBy(asc(memberships.createdAt), asc(memberships.id));
  // 支出と負担額の間に、ほかの書き込みが入らないように、1回で読む。
  const read = async (where: SQL | undefined) =>
    toTransactions(...(await orm.batch([select(where), selectShares(where)])));

  // whereに合う支出があるときだけ、負担額を足す。
  const insertShares = (
    groupId: string,
    transactionId: string,
    shares: Share[],
    where: SQL | undefined,
  ) =>
    orm.insert(transactionShares).select(
      orm
        // 項目の順番がテーブルの定義と違うと、Drizzleがエラーにする。
        .select({
          groupId: sql`${groupId}`.as("group_id"),
          transactionId: sql`${transactionId}`.as("transaction_id"),
          memberId: sql`value ->> 'memberId'`.as("member_id"),
          amount: sql`value ->> 'amount'`.as("amount"),
        })
        .from(sql`json_each(${JSON.stringify(shares)})`)
        .where(exists(orm.select().from(transactions).where(where))),
    );
  const splitMethodOf = (draft: TransactionDraft) =>
    draft.kind === "expense" ? draft.split.method : null;
  const receiverOf = (draft: TransactionDraft) =>
    draft.kind === "income" ? draft.memberId : null;
  const receiverInGroup = (groupId: string, draft: TransactionDraft) =>
    draft.kind === "income"
      ? exists(memberInGroup(orm, groupId, draft.memberId))
      : undefined;

  return {
    list: (access, { from, to }) =>
      withDbErrorLog(FAILED, () =>
        read(
          and(
            eq(transactions.groupId, access.groupId),
            between(transactions.date, from, to),
          ),
        ),
      ),
    search: (access, { q, from, to, categoryIds }) =>
      withDbErrorLog(FAILED, () =>
        read(
          and(
            eq(transactions.groupId, access.groupId),
            between(transactions.date, from, to),
            isOneOf(transactions.categoryId, categoryIds),
            or(
              anyIncludes([transactions.note], q),
              // 負担額を読む問い合わせにはカテゴリの表がないので、別に調べる。
              inArray(
                transactions.categoryId,
                orm
                  .select({ id: categories.id })
                  .from(categories)
                  .where(
                    and(
                      eq(categories.groupId, access.groupId),
                      anyIncludes([categories.name], q),
                    ),
                  ),
              ),
            ),
          ),
        ),
      ),
    find: (access, transactionId) =>
      withDbErrorLog(
        FAILED,
        async () => (await read(byId(access.groupId, transactionId)))[0],
      ),
    listMemberIds: (access) =>
      withDbErrorLog(FAILED, async () => {
        const rows = await orm
          .select({ id: memberships.id })
          .from(memberships)
          .where(eq(memberships.groupId, access.groupId))
          .orderBy(asc(memberships.createdAt), asc(memberships.id));
        return rows.map(({ id }) => id);
      }),
    create: (access, transactionId, draft, shares) =>
      withDbErrorLog(FAILED, async () => {
        const { groupId } = access;
        const target = byId(groupId, transactionId);
        // 前からある支出には必ず負担額があるので、いま作ったものだけに足せる。
        const justCreated = and(
          target,
          eq(transactions.kind, draft.kind),
          notExists(
            orm
              .select()
              .from(transactionShares)
              .where(eq(transactionShares.transactionId, transactionId)),
          ),
        );
        const [inserted, , rows, shareRows] = await orm.batch([
          orm
            .insert(transactions)
            .select(
              orm
                .select({
                  id: sql`${transactionId}`.as("id"),
                  groupId: sql`${groupId}`.as("group_id"),
                  kind: sql`${draft.kind}`.as("kind"),
                  memberId: sql`${receiverOf(draft)}`.as("member_id"),
                  categoryId: sql`${draft.categoryId}`.as("category_id"),
                  amount: sql`${draft.amount}`.as("amount"),
                  date: sql`${draft.date}`.as("date"),
                  splitMethod: sql`${splitMethodOf(draft)}`.as("split_method"),
                  note: sql`${draft.note}`.as("note"),
                  createdAt: sql`${deps.clock.now().toISOString()}`.as(
                    "created_at",
                  ),
                  version: sql`1`.as("version"),
                })
                .from(sql`(SELECT 1)`)
                // 書き込みと同じ文に入れて、確認した後に変わらないようにする。
                .where(
                  and(
                    notExists(recordWithId(orm, transactions, transactionId)),
                    receiverInGroup(groupId, draft),
                    exists(
                      selectableCategory(
                        orm,
                        groupId,
                        draft.kind,
                        draft.categoryId,
                      ),
                    ),
                  ),
                ),
            )
            .returning({ id: transactions.id }),
          insertShares(groupId, transactionId, shares, justCreated),
          select(target),
          selectShares(target),
        ]);
        return inserted.length > 0
          ? toTransactions(rows, shareRows)[0]
          : undefined;
      }),
    isIdTaken: (access, transactionId) =>
      withDbErrorLog(FAILED, () =>
        isIdInOtherGroup(orm, transactions, transactionId, access.groupId),
      ),
    update: (access, transactionId, version, draft, shares) =>
      withDbErrorLog(FAILED, async () => {
        const { groupId } = access;
        const target = byId(groupId, transactionId);
        const writable = and(
          target,
          eq(transactions.version, version),
          receiverInGroup(groupId, draft),
          or(
            eq(transactions.categoryId, draft.categoryId),
            exists(
              selectableCategory(orm, groupId, draft.kind, draft.categoryId),
            ),
          ),
        );
        // 3つの書き込みを同じ条件にそろえる。支出を先に変えると条件が合わなくなるので、
        // 負担額を先に入れ替える。
        const [, , updated, rows, shareRows] = await orm.batch([
          orm
            .delete(transactionShares)
            .where(
              and(
                eq(transactionShares.groupId, groupId),
                eq(transactionShares.transactionId, transactionId),
                exists(orm.select().from(transactions).where(writable)),
              ),
            ),
          insertShares(groupId, transactionId, shares, writable),
          orm
            .update(transactions)
            .set({
              memberId: receiverOf(draft),
              categoryId: draft.categoryId,
              amount: draft.amount,
              date: draft.date,
              splitMethod: splitMethodOf(draft),
              note: draft.note,
              version: sql`${transactions.version} + 1`,
            })
            .where(writable)
            .returning({ id: transactions.id }),
          select(target),
          selectShares(target),
        ]);
        return updated.length > 0
          ? toTransactions(rows, shareRows)[0]
          : undefined;
      }),
    delete: (access, transactionId) =>
      withDbErrorLog(FAILED, async () => {
        // 負担額は、外部キーのON DELETE CASCADEで一緒に消える。
        const deleted = await orm
          .delete(transactions)
          .where(byId(access.groupId, transactionId))
          .returning({ id: transactions.id });
        return deleted.length > 0;
      }),
    findInvalidReferences: (access, { kind, memberId, categoryId }) =>
      withDbErrorLog(FAILED, async () => {
        const [foundMember, foundCategory] = await Promise.all([
          memberId === null ||
            memberInGroup(orm, access.groupId, memberId).get(),
          categoryId === null ||
            selectableCategory(orm, access.groupId, kind, categoryId).get(),
        ]);
        return { member: !foundMember, category: !foundCategory };
      }),
  };
}

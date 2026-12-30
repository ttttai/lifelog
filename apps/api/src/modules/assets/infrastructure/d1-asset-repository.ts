import { ASSET_KINDS } from "@lifelog/domain";
import { and, asc, eq, exists, type SQL, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { Clock } from "../../../shared/application/clock";
import type { IdGenerator } from "../../../shared/application/id-generator";
import { memberInGroup } from "../../../shared/infrastructure/group-references";
import { withDbErrorLog } from "../../../shared/infrastructure/log-db-error";
import {
  assetAccounts,
  assetBalances,
} from "../../../shared/infrastructure/schema";
import type { AssetRepository } from "../application/asset-repository";

const FAILED = "資産の読み書きに失敗しました";

const columns = {
  id: assetAccounts.id,
  name: assetAccounts.name,
  kind: assetAccounts.kind,
  memberId: assetAccounts.memberId,
};

export function createD1AssetRepository(
  db: D1Database,
  deps: { clock: Clock; ids: IdGenerator },
): AssetRepository {
  const orm = drizzle(db);
  const byId = (groupId: string, accountId: string) =>
    and(eq(assetAccounts.groupId, groupId), eq(assetAccounts.id, accountId));
  /** 二人の口座か、グループのメンバーの口座。 */
  const isOwnerValid = (groupId: string, memberId: string | null): SQL =>
    memberId === null ? sql`1` : exists(memberInGroup(orm, groupId, memberId));

  return {
    list: (access) =>
      withDbErrorLog(FAILED, async () => {
        const [accounts, balances] = await orm.batch([
          orm
            .select(columns)
            .from(assetAccounts)
            .where(eq(assetAccounts.groupId, access.groupId))
            .orderBy(asc(assetAccounts.createdAt), asc(assetAccounts.id)),
          orm
            .select({
              month: assetBalances.month,
              accountId: assetBalances.accountId,
              amount: assetBalances.amount,
            })
            .from(assetBalances)
            .where(eq(assetBalances.groupId, access.groupId))
            .orderBy(asc(assetBalances.month), asc(assetBalances.accountId)),
        ]);
        return {
          accounts: ASSET_KINDS.flatMap((kind) =>
            accounts.filter((account) => account.kind === kind),
          ),
          records: [...Map.groupBy(balances, ({ month }) => month)].map(
            ([month, rows]) => ({
              month,
              balances: rows.map(({ accountId, amount }) => ({
                accountId,
                amount,
              })),
            }),
          ),
        };
      }),
    createAccount: (access, { name, kind, memberId }) =>
      withDbErrorLog(FAILED, () =>
        orm
          .insert(assetAccounts)
          .select(
            // 項目の順番がテーブルの定義と違うと、Drizzleがエラーにする。
            orm
              .select({
                id: sql`${deps.ids.next()}`.as("id"),
                groupId: sql`${access.groupId}`.as("group_id"),
                memberId: sql`${memberId}`.as("member_id"),
                kind: sql`${kind}`.as("kind"),
                name: sql`${name}`.as("name"),
                createdAt: sql`${deps.clock.now().toISOString()}`.as(
                  "created_at",
                ),
              })
              .from(sql`(SELECT 1)`)
              .where(isOwnerValid(access.groupId, memberId)),
          )
          .returning(columns)
          .get(),
      ),
    updateAccount: (access, accountId, { name, kind, memberId }) =>
      withDbErrorLog(FAILED, async () => {
        const [updated, found] = await orm.batch([
          orm
            .update(assetAccounts)
            .set({ name, kind, memberId })
            .where(
              and(
                byId(access.groupId, accountId),
                isOwnerValid(access.groupId, memberId),
              ),
            )
            .returning(columns),
          orm
            .select({ id: assetAccounts.id })
            .from(assetAccounts)
            .where(byId(access.groupId, accountId)),
        ]);
        const [account] = updated;
        if (account) return { result: "saved", account };
        return { result: found.length > 0 ? "not_member" : "not_found" };
      }),
    deleteAccount: (access, accountId) =>
      withDbErrorLog(FAILED, async () => {
        const deleted = await orm
          .delete(assetAccounts)
          .where(byId(access.groupId, accountId))
          .returning({ id: assetAccounts.id });
        return deleted.length > 0;
      }),
    saveRecord: (access, month, balances) =>
      withDbErrorLog(FAILED, async () => {
        // D1は1つの文に渡せる値が100個までなので、金額はJSONで1つにまとめる。
        const sent = JSON.stringify(balances);
        // 送られた口座のうち、グループにあるもの。
        const known = sql`FROM json_each(${sent}) AS sent JOIN asset_accounts AS account ON account.id = sent.value ->> 'accountId' AND account.group_id = ${access.groupId}`;
        const saved = await orm.all<{ accountId: string }>(
          sql`INSERT INTO asset_balances(group_id, account_id, month, amount)
            SELECT account.group_id, account.id, ${month}, sent.value ->> 'amount' ${known}
            WHERE (SELECT count(*) ${known}) = json_array_length(${sent})
            ON CONFLICT(account_id, month) DO UPDATE SET amount = excluded.amount
            RETURNING account_id AS accountId`,
        );
        return saved.length === balances.length;
      }),
    deleteRecord: (access, month) =>
      withDbErrorLog(FAILED, async () => {
        await orm
          .delete(assetBalances)
          .where(
            and(
              eq(assetBalances.groupId, access.groupId),
              eq(assetBalances.month, month),
            ),
          );
      }),
  };
}

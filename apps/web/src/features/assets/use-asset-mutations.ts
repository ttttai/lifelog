import {
  ASSET_KINDS,
  type AssetAccount,
  type AssetAccountDraft,
  type AssetBalance,
  type AssetRecord,
  assetAccountSchema,
  assetRecordSchema,
  type YearMonth,
} from "@lifelog/contract";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { isNotFound, requestJson } from "../../lib/api-client";
import { checkGroup } from "../../lib/query-client";
import { reloadAssets, updateAssets } from "./asset-queries";

const accountsPath = (groupId: string) =>
  `/api/groups/${groupId}/asset-accounts`;
const accountPath = (groupId: string, accountId: string) =>
  `${accountsPath(groupId)}/${encodeURIComponent(accountId)}`;
const recordPath = (groupId: string, month: YearMonth) =>
  `/api/groups/${groupId}/asset-records/${month}`;

/** APIと同じ順に並べる。同じ種類の中の順は変えない。 */
const sortByKind = (accounts: AssetAccount[]) =>
  accounts.toSorted(
    (a, b) => ASSET_KINDS.indexOf(a.kind) - ASSET_KINDS.indexOf(b.kind),
  );

export function useCreateAssetAccount(groupId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (draft: AssetAccountDraft) =>
      requestJson(accountsPath(groupId), {
        method: "POST",
        body: draft,
        schema: assetAccountSchema,
      }),
    onSuccess: (created) =>
      updateAssets(client, groupId, (current) => ({
        ...current,
        accounts: sortByKind([
          ...current.accounts.filter(({ id }) => id !== created.id),
          created,
        ]),
      })),
    onError: (error) => {
      if (isNotFound(error)) checkGroup(client);
    },
    onSettled: () => reloadAssets(client, groupId),
  });
}

export function useUpdateAssetAccount(groupId: string, accountId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (draft: AssetAccountDraft) =>
      requestJson(accountPath(groupId, accountId), {
        method: "PUT",
        body: draft,
        schema: assetAccountSchema,
      }),
    onSuccess: (updated) =>
      updateAssets(client, groupId, (current) => ({
        ...current,
        accounts: sortByKind(
          current.accounts.map((account) =>
            account.id === accountId ? updated : account,
          ),
        ),
      })),
    onError: (error) => {
      if (isNotFound(error)) checkGroup(client);
    },
    onSettled: () => reloadAssets(client, groupId),
  });
}

/** 月ごとの金額も消える。 */
export function useDeleteAssetAccount(groupId: string, accountId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () =>
      requestJson(accountPath(groupId, accountId), {
        method: "DELETE",
        schema: z.undefined(),
      }),
    onSuccess: () =>
      updateAssets(client, groupId, ({ accounts, records }) => ({
        accounts: accounts.filter(({ id }) => id !== accountId),
        records: records
          .map(({ month, balances }) => ({
            month,
            balances: balances.filter((each) => each.accountId !== accountId),
          }))
          .filter(({ balances }) => balances.length > 0),
      })),
    onError: (error) => {
      if (isNotFound(error)) checkGroup(client);
    },
    onSettled: () => reloadAssets(client, groupId),
  });
}

export function useSaveAssetRecord(groupId: string, month: YearMonth) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (balances: AssetBalance[]) =>
      requestJson(recordPath(groupId, month), {
        method: "PUT",
        body: { balances },
        schema: assetRecordSchema,
      }),
    onSuccess: (saved) =>
      updateAssets(client, groupId, (current) => ({
        ...current,
        records: mergeRecord(current.records, saved),
      })),
    onError: (error) => {
      if (isNotFound(error)) checkGroup(client);
    },
    onSettled: () => reloadAssets(client, groupId),
  });
}

/** 送らなかった口座の金額は、そのまま残る。 */
function mergeRecord(records: AssetRecord[], saved: AssetRecord) {
  const sent = new Set(saved.balances.map(({ accountId }) => accountId));
  const kept =
    records
      .find(({ month }) => month === saved.month)
      ?.balances.filter(({ accountId }) => !sent.has(accountId)) ?? [];
  return [
    ...records.filter(({ month }) => month !== saved.month),
    { ...saved, balances: [...kept, ...saved.balances] },
  ].sort((a, b) => (a.month < b.month ? -1 : 1));
}

export function useDeleteAssetRecord(groupId: string, month: YearMonth) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () =>
      requestJson(recordPath(groupId, month), {
        method: "DELETE",
        schema: z.undefined(),
      }),
    onSuccess: () =>
      updateAssets(client, groupId, (current) => ({
        ...current,
        records: current.records.filter((record) => record.month !== month),
      })),
    onError: (error) => {
      if (isNotFound(error)) checkGroup(client);
    },
    onSettled: () => reloadAssets(client, groupId),
  });
}

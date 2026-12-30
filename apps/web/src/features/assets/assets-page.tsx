import type { AssetsResponse, Group } from "@lifelog/contract";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ItemLoading } from "../../components/item-placeholders";
import { ReloadErrorNotice } from "../../components/load-error";
import { Screen } from "../../components/screen";
import { SubHeader } from "../../components/sub-header";
import { hasFailed } from "../../lib/query-client";
import { assetsQuery } from "./asset-queries";

/** 資産を読み込んで出す画面の枠。 */
export function AssetsPage({
  group,
  title,
  leading,
  action,
  children,
}: {
  group: Group;
  title: string;
  leading: ReactNode;
  action?: (data: AssetsResponse) => ReactNode;
  children: (data: AssetsResponse) => ReactNode;
}) {
  const query = useQuery(assetsQuery(group.id));
  return (
    <Screen className="pt-1">
      <SubHeader
        title={title}
        leading={leading}
        action={query.data && action?.(query.data)}
      />
      {query.data ? (
        children(query.data)
      ) : (
        <ItemLoading
          failureMessage="資産を読み込めませんでした"
          failed={hasFailed(query)}
          retrying={query.isFetching}
          onRetry={() => query.refetch()}
        />
      )}
      <ReloadErrorNotice queries={[query]} className="mt-auto" />
    </Screen>
  );
}

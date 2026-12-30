import type { AssetKind, AssetsResponse, Group } from "@lifelog/contract";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Chevron } from "../../components/chevron";
import { BackLink } from "../../components/sub-header";
import { cn } from "../../lib/cn";
import { monthEndLabel, monthLabel } from "../../lib/date-label";
import { ownerName } from "../../lib/member-owner";
import { formatSignedYen, formatYen } from "../../lib/yen";
import { AssetChart } from "./asset-chart";
import { accountColor, accountOwner, assetKinds } from "./asset-kinds";
import { AssetSummary } from "./asset-summary";
import { type AssetSearch, type AssetView, assetView } from "./asset-view";
import { AssetsPage } from "./assets-page";
import { RangeSwitch } from "./range-switch";

type Props = {
  group: Group;
  kind: AssetKind;
  /** 省略すると全体。 */
  member?: string;
  search: AssetSearch;
  onSearchChange: (change: AssetSearch) => void;
};

/** 1つの種類の、口座ごとの推移。 */
export function AssetKindScreen(props: Props) {
  return (
    <AssetsPage
      group={props.group}
      title={assetKinds[props.kind].label}
      leading={<BackLink to="/assets" search={(current) => current} />}
    >
      {(data) => <Kind data={data} {...props} />}
    </AssetsPage>
  );
}

function Kind({
  data,
  group,
  kind,
  member,
  search,
  onSearchChange,
}: Props & { data: AssetsResponse }) {
  const view = assetView(data, { ...search, member, kind });
  if (!view || view.accounts.length === 0) {
    return (
      <p className="flex flex-1 items-center justify-center text-sm text-sub">
        この種類の口座はありません
      </p>
    );
  }
  const { month } = view;
  return (
    <>
      <AssetSummary
        // ここにはメンバーの切り替えがないので、絞っていることを書く。
        label={[
          `${monthLabel(month)}末`,
          member && ownerName(member, group.members),
        ]
          .filter(Boolean)
          .join("・")}
        total={view.totalOf(month)}
        change={view.changeOf(month)}
      />
      <RangeSwitch
        value={search.range}
        onChange={(range) => onSearchChange({ ...search, range })}
      />
      <AssetChart
        months={view.months}
        series={view.accounts.map((account) => ({
          key: account.id,
          color: accountColor(account, data.accounts),
          amountOf: (month) => view.totalOf(month, [account]),
        }))}
        value={month}
        onChange={(asOf) => onSearchChange({ ...search, asOf })}
      />
      <Section title="口座">
        {view.accounts.map((account) => {
          const { amount, change } = view.accountAmount(account);
          return (
            <li key={account.id}>
              <Link
                to="/assets/accounts/$accountId"
                params={{ accountId: account.id }}
                className={cn(rowClass, "min-h-[60px]")}
              >
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-3 shrink-0 rounded-[3px]",
                        accountColor(account, data.accounts),
                      )}
                    />
                    <span className="min-w-0 wrap-anywhere">
                      {account.name}
                    </span>
                  </span>
                  <span className="block text-xs/5 text-sub">
                    {accountOwner(account, group)}
                  </span>
                </span>{" "}
                <span className="text-right tabular-nums">
                  <span className="block font-bold">
                    {amount === undefined ? "–" : formatYen(amount)}
                  </span>
                  <span className="block text-xs/5 text-sub">
                    {change !== undefined && formatSignedYen(change)}
                  </span>
                </span>
                <Chevron className="ml-1" />
              </Link>
            </li>
          );
        })}
      </Section>
      <Section title="月ごとの記録">
        <MonthRows view={view} />
      </Section>
    </>
  );
}

const rowClass =
  "flex items-center gap-2 rounded-lg py-2 text-sm/5 focus-visible:outline-2 focus-visible:outline-link";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="px-1 pt-6">
      <h2 className="pb-1 text-xs font-bold text-sub">{title}</h2>
      <ul className="divide-y divide-line">{children}</ul>
    </section>
  );
}

/** グラフに出している期間の記録を、新しい順に並べる。 */
function MonthRows({ view }: { view: AssetView }) {
  const newest = view.months.at(-1) ?? view.month;
  return view.months.toReversed().map((month) => {
    const total = view.totalOf(month);
    if (total === undefined) return null;
    const change = view.changeOf(month);
    return (
      <li key={month}>
        <Link
          to="/assets/records/$month"
          params={{ month }}
          className={cn(rowClass, "min-h-11 tabular-nums")}
        >
          <span className="flex-1">{monthEndLabel(month, newest)}</span>{" "}
          <span className="text-[13px] text-sub">
            {change && formatSignedYen(change.amount)}
          </span>{" "}
          <span className="min-w-[110px] text-right font-bold">
            {formatYen(total)}
          </span>
          <Chevron className="ml-1" />
        </Link>
      </li>
    );
  });
}

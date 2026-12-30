import {
  ASSET_KINDS,
  type AssetKind,
  type AssetsResponse,
  type Group,
} from "@lifelog/contract";
import { Link } from "@tanstack/react-router";
import { Chevron } from "../../components/chevron";
import { MemberSwitch } from "../../components/member-switch";
import { BackLink } from "../../components/sub-header";
import { cn } from "../../lib/cn";
import { monthLabel } from "../../lib/date-label";
import { shareLabel } from "../../lib/share-label";
import { formatYen } from "../../lib/yen";
import { AssetChart } from "./asset-chart";
import { assetKinds, kindColor } from "./asset-kinds";
import { AssetSummary } from "./asset-summary";
import { type AssetSearch, type AssetView, assetView } from "./asset-view";
import { AssetsPage } from "./assets-page";
import { RangeSwitch } from "./range-switch";

type Props = {
  group: Group;
  /** 省略すると全体。 */
  member?: string;
  search: AssetSearch;
  onMemberChange: (member: string | undefined) => void;
  onSearchChange: (change: AssetSearch) => void;
};

export function AssetsScreen(props: Props) {
  return (
    <AssetsPage
      group={props.group}
      title="資産"
      leading={<BackLink to="/account-book" />}
    >
      {(data) => <Assets data={data} {...props} />}
    </AssetsPage>
  );
}

function Assets({
  data,
  group,
  member,
  search,
  onMemberChange,
  onSearchChange,
}: Props & { data: AssetsResponse }) {
  const view = assetView(data, { ...search, member });
  if (!view) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-5">
        <p className="text-center text-sm text-balance text-sub">
          月末に口座の金額を記録すると、資産の推移が見られます
        </p>
      </div>
    );
  }
  const { month } = view;
  const accountsOf = (kind: AssetKind) =>
    view.accounts.filter((account) => account.kind === kind);
  return (
    <>
      <div className="pt-1">
        <MemberSwitch
          members={group.members}
          myMemberId={group.myMemberId}
          value={member}
          onChange={onMemberChange}
        />
      </div>
      <AssetSummary
        label={`${monthLabel(month)}末の資産`}
        total={view.totalOf(month)}
        change={view.changeOf(month)}
      />
      <RangeSwitch
        value={search.range}
        onChange={(range) => onSearchChange({ ...search, range })}
      />
      <AssetChart
        months={view.months}
        series={ASSET_KINDS.map((kind) => ({
          key: kind,
          color: kindColor(kind),
          amountOf: (month) => view.totalOf(month, accountsOf(kind)),
        }))}
        value={month}
        onChange={(asOf) => onSearchChange({ ...search, asOf })}
      />
      <KindList view={view} />
    </>
  );
}

/** 棒グラフの上から順に並べる。 */
function KindList({ view }: { view: AssetView }) {
  const total = view.totalOf(view.month);
  if (total === undefined) return null;
  const kinds = ASSET_KINDS.toReversed().filter((kind) =>
    view.accounts.some((account) => account.kind === kind),
  );
  return (
    <ul className="mt-3 divide-y divide-line px-1">
      {kinds.map((kind) => {
        const amount =
          view.totalOf(
            view.month,
            view.accounts.filter((account) => account.kind === kind),
          ) ?? 0;
        return (
          <li key={kind}>
            <Link
              to="/assets/kinds/$kind"
              params={{ kind }}
              search={(current) => current}
              className="flex min-h-[46px] items-center gap-2 rounded-lg py-2 text-sm/5 focus-visible:outline-2 focus-visible:outline-link"
            >
              <span
                aria-hidden="true"
                className={cn("size-3 shrink-0 rounded-[3px]", kindColor(kind))}
              />
              <span className="flex-1">{assetKinds[kind].label}</span>{" "}
              <span className="text-[13px] text-sub tabular-nums">
                {shareLabel(amount, total)}
              </span>{" "}
              <span className="min-w-[110px] text-right font-bold tabular-nums">
                {formatYen(amount)}
              </span>
              <Chevron className="ml-1" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

import {
  ASSET_KINDS,
  type AssetAccount,
  type AssetKind,
  type AssetsResponse,
  type Group,
  type LocalDate,
  monthToRecord,
  toYearMonth,
  type YearMonth,
} from "@lifelog/contract";
import { Link } from "@tanstack/react-router";
import { Chevron } from "../../components/chevron";
import { MemberSwitch } from "../../components/member-switch";
import { BackLink, headerActionClass } from "../../components/sub-header";
import { buttonVariants } from "../../components/ui/button";
import { cn } from "../../lib/cn";
import { monthEndLabel, monthLabel } from "../../lib/date-label";
import { shareLabel } from "../../lib/share-label";
import { formatYen } from "../../lib/yen";
import { AssetChart } from "./asset-chart";
import { accountOwner, assetKinds, kindColor } from "./asset-kinds";
import { AssetSummary } from "./asset-summary";
import { type AssetSearch, type AssetView, assetView } from "./asset-view";
import { AssetsPage } from "./assets-page";
import { RangeSwitch } from "./range-switch";

type Props = {
  group: Group;
  /** 省略すると全体。 */
  member?: string;
  search: AssetSearch;
  today: LocalDate;
  onMemberChange: (member: string | undefined) => void;
  onSearchChange: (change: AssetSearch) => void;
};

export function AssetsScreen(props: Props) {
  return (
    <AssetsPage
      group={props.group}
      title="資産"
      leading={<BackLink to="/account-book" />}
      action={(data) => <EditRecordLink data={data} {...props} />}
    >
      {(data) => <Assets data={data} {...props} />}
    </AssetsPage>
  );
}

/** 選んでいる月の記録を直す。まだなければ、後から入れる。 */
function EditRecordLink({
  data,
  member,
  search,
}: Props & { data: AssetsResponse }) {
  const view = assetView(data, { ...search, member });
  if (!view) return null;
  return (
    <Link
      to="/assets/records/$month"
      params={{ month: view.month }}
      className={headerActionClass}
    >
      {view.isRecorded ? "記録を直す" : "記録する"}
    </Link>
  );
}

/** 次に記録する月があれば、そのボタンを出す。 */
function RecordLink({
  data,
  today,
}: {
  data: AssetsResponse;
  today: LocalDate;
}) {
  const month: YearMonth | undefined = monthToRecord(
    today,
    data.records.map(({ month }) => month),
  );
  if (!month) return null;
  return (
    <Link
      to="/assets/records/$month"
      params={{ month }}
      className={buttonVariants()}
    >
      {monthEndLabel(month, toYearMonth(today))}の資産を記録
    </Link>
  );
}

function Assets({
  data,
  group,
  member,
  search,
  today,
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
        <RecordLink data={data} today={today} />
        {data.accounts.length > 0 && (
          <AccountLinks accounts={data.accounts} group={group} />
        )}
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
      <div className="pt-7">
        <RecordLink data={data} today={today} />
      </div>
    </>
  );
}

/** 記録がないと種類ごとの画面に進めないので、ここから口座を直したり消したりする。 */
function AccountLinks({
  accounts,
  group,
}: {
  accounts: AssetAccount[];
  group: Group;
}) {
  return (
    <ul
      aria-label="口座"
      className="w-full divide-y divide-line border-y border-line"
    >
      {accounts.map((account) => (
        <li key={account.id}>
          <Link
            to="/assets/accounts/$accountId"
            params={{ accountId: account.id }}
            className="flex min-h-[46px] items-center gap-2 rounded-lg px-1 py-2 text-sm/5 focus-visible:outline-2 focus-visible:outline-link"
          >
            <span className="min-w-0 flex-1 wrap-anywhere">{account.name}</span>{" "}
            <span className="text-xs text-sub">
              {accountOwner(account, group)}
            </span>
            <Chevron />
          </Link>
        </li>
      ))}
    </ul>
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

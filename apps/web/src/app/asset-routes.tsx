import {
  ASSET_KINDS,
  type Group,
  parseYearMonth,
  toYearMonth,
} from "@lifelog/contract";
import {
  Navigate,
  useNavigate,
  useParams,
  useRouter,
  useSearch,
} from "@tanstack/react-router";
import { useShowSavedNotice } from "../components/saved-notice";
import { AssetKindScreen } from "../features/assets/asset-kind-screen";
import type { AssetSearch } from "../features/assets/asset-view";
import { AssetsScreen } from "../features/assets/assets-screen";
import { EditAccountScreen } from "../features/assets/edit-account-screen";
import { RecordScreen } from "../features/assets/record-screen";
import { knownMember } from "../lib/member-owner";
import { useToday } from "../lib/use-today";
import type { CalendarSearch } from "./calendar-search";
import { useFormSheet } from "./use-form-sheet";
import { useLeave } from "./use-leave";
import { withGroup } from "./with-group";

/** 戻るボタンで切り替えをたどらないように、履歴は置き換える。 */
function useChangeSearch() {
  const navigate = useNavigate();
  return (change: AssetSearch & CalendarSearch) =>
    navigate({
      to: ".",
      search: (current) => ({ ...current, ...change }),
      replace: true,
      // グラフの月を選んだときに、画面が上に動かないようにする。
      resetScroll: false,
    });
}

export const Assets = withGroup(function Assets({ group }) {
  const { member, range, asOf } = useSearch({ from: "/assets" });
  const change = useChangeSearch();
  return (
    <AssetsScreen
      group={group}
      member={knownMember(group, member)}
      search={{ range, asOf }}
      today={useToday()}
      onMemberChange={(member) => change({ member })}
      onSearchChange={change}
    />
  );
});

export const AssetKindDetail = withGroup(function AssetKindDetail({ group }) {
  const params = useParams({ from: "/assets/kinds/$kind" });
  const { member, range, asOf } = useSearch({ from: "/assets/kinds/$kind" });
  const change = useChangeSearch();
  const kind = ASSET_KINDS.find((each) => each === params.kind);
  if (!kind) return <Navigate to="/assets" replace />;
  return (
    <AssetKindScreen
      group={group}
      kind={kind}
      member={knownMember(group, member)}
      search={{ range, asOf }}
      onSearchChange={change}
    />
  );
});

/** 開く前の画面に戻り、保存できたことを知らせる。 */
function useLeaveSaved() {
  const router = useRouter();
  const leave = useLeave("/assets");
  const showSavedNotice = useShowSavedNotice();
  return (onArrive?: (pathname: string) => void) =>
    leave(undefined, () => {
      const { pathname } = router.history.location;
      showSavedNotice(pathname);
      onArrive?.(pathname);
    });
}

export const AssetRecordForm = withGroup(function AssetRecordForm({ group }) {
  const params = useParams({ from: "/assets/records/$month" });
  const thisMonth = toYearMonth(useToday());
  const month = parseYearMonth(params.month);
  // まだ来ていない月は記録できない。
  if (!month || month > thisMonth) return <Navigate to="/assets" replace />;
  return (
    <EditRecord key={month} group={group} month={month} thisMonth={thisMonth} />
  );
});

function EditRecord(props: { group: Group; month: string; thisMonth: string }) {
  const sheet = useFormSheet(props.group);
  const leave = useLeave("/assets");
  const leaveSaved = useLeaveSaved();
  const navigate = useNavigate();
  return (
    <RecordScreen
      {...props}
      accountSheet={{
        isOpen: sheet.name === "assetAccount",
        open: () => sheet.open("assetAccount"),
        close: sheet.close,
      }}
      onClose={() => leave()}
      onSaved={() =>
        leaveSaved((pathname) => {
          // 別の月を見ていても、記録した月の金額を出す。
          if (pathname !== "/assets") return;
          navigate({
            to: "/assets",
            search: (current) => ({ ...current, asOf: props.month }),
            replace: true,
          });
        })
      }
    />
  );
}

export const EditAssetAccount = withGroup(function EditAssetAccount({ group }) {
  const { accountId } = useParams({ from: "/assets/accounts/$accountId" });
  const leave = useLeave("/assets");
  const leaveSaved = useLeaveSaved();
  return (
    <EditAccountScreen
      key={accountId}
      group={group}
      accountId={accountId}
      onClose={() => leave()}
      onSaved={() => leaveSaved()}
    />
  );
});

import { ASSET_KINDS } from "@lifelog/contract";
import {
  Navigate,
  useNavigate,
  useParams,
  useSearch,
} from "@tanstack/react-router";
import { AssetKindScreen } from "../features/assets/asset-kind-screen";
import type { AssetSearch } from "../features/assets/asset-view";
import { AssetsScreen } from "../features/assets/assets-screen";
import { knownMember } from "../lib/member-owner";
import type { CalendarSearch } from "./calendar-search";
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

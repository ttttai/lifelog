import { createHash } from "node:crypto";
import {
  CATEGORY_MAX_COUNT,
  type CategoryColor,
  checkCategory,
  checkFixedCost,
  checkFixedCostEnd,
  checkTransaction,
  type Share,
  type SplitMethod,
} from "@lifelog/domain";
import type { OldExport } from "./old-export";

type Kind = "expense" | "income";

export type Settings = {
  /** 取り込む「わが家計」のグループの番号。 */
  oldGroupId: string;
  /** 「わが家計」のメンバーの番号から、LifeLogのメンバーの番号へ。 */
  members: Record<string, string>;
  /** `expense:旧名` から、LifeLogでの名前へ。 */
  categories?: Record<string, string>;
};

/** LifeLogに今ある内容。 */
export type Current = {
  groupId: string;
  /** 参加した順。 */
  memberIds: string[];
  /** 同じ名前があれば、先にあるものに入れる。 */
  categories: { id: string; kind: Kind; name: string; sortOrder: number }[];
  /** 支出、収入、固定費の番号。変換から除く。 */
  recordIds: ReadonlySet<string>;
};

/** 入れる行。列の名前はLifeLogのテーブルのまま。 */
export type ImportRows = {
  categories: {
    id: string;
    group_id: string;
    kind: Kind;
    name: string;
    color: CategoryColor;
    sort_order: number;
    hidden_at: string | null;
  }[];
  transactions: {
    id: string;
    group_id: string;
    kind: Kind;
    member_id: string | null;
    category_id: string;
    amount: number;
    date: string;
    split_method: SplitMethod | null;
    note: string | null;
    created_at: string;
  }[];
  transactionShares: {
    group_id: string;
    transaction_id: string;
    member_id: string;
    amount: number;
  }[];
  fixedCosts: {
    id: string;
    group_id: string;
    name: string;
    end_month: string | null;
  }[];
  fixedCostRevisions: {
    id: string;
    group_id: string;
    fixed_cost_id: string;
    effective_month: string;
    amount: number;
    category_id: string;
    split_method: SplitMethod;
    day_of_month: number;
  }[];
  fixedCostShares: {
    group_id: string;
    revision_id: string;
    member_id: string;
    amount: number;
  }[];
};

export type Problem = { record: string; reason: string };

export const KIND_NAMES = { expense: "支出", income: "収入" } as const;

const COLORS: Record<string, CategoryColor> = {
  food: "red",
  wine: "red",
  orange: "orange",
  home: "amber",
  utilities: "amber",
  olive: "lime",
  salary: "green",
  mint: "teal",
  transport: "teal",
  sky: "sky",
  daily: "blue",
  indigo: "blue",
  navy: "blue",
  leisure: "violet",
  extra: "fuchsia",
  rose: "pink",
  other: "slate",
  charcoal: "slate",
};

const RENAMED: Record<string, string> = { "expense:光熱費": "水道光熱" };

const toIso = (value: string) => new Date(value).toISOString();

const reasonsOf = (errors: { path: string; reason: string }[]) =>
  errors.map(({ path, reason }) => `${path}: ${reason}`).join("、");

/** 作り直しても同じになる番号。自分で決めた値から作るUUIDなので、バージョン8にする。 */
function stableId(name: string): string {
  const bytes = createHash("sha256").update(name).digest().subarray(0, 16);
  bytes.writeUInt8((bytes.readUInt8(6) & 0x0f) | 0x80, 6);
  bytes.writeUInt8((bytes.readUInt8(8) & 0x3f) | 0x80, 8);
  return bytes
    .toString("hex")
    .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

/** 「わが家計」は分け方を保存していないので、負担額から決める。 */
function methodOf(shares: Share[]): SplitMethod {
  const amounts = shares.map(({ amount }) => amount).filter((n) => n > 0);
  const [first = 0, second] = amounts;
  if (second === undefined) return "single";
  return Math.abs(first - second) <= 1 ? "half" : "custom";
}

function memberProblem(
  old: OldExport,
  current: Current,
  { oldGroupId, members }: Settings,
): string | undefined {
  if (!old.groups.some(({ id }) => id === oldGroupId)) {
    return "oldGroupIdが「わが家計」のグループにない";
  }
  const oldIds = new Set(
    old.members
      .filter(({ group_id }) => group_id === oldGroupId)
      .map(({ id }) => id),
  );
  const pairs = Object.entries(members);
  const valid =
    pairs.length === 2 &&
    new Set(pairs.map(([, id]) => id)).size === 2 &&
    pairs.every(
      ([oldId, id]) => oldIds.has(oldId) && current.memberIds.includes(id),
    );
  return valid ? undefined : "membersに、二人の対応を正しく書いていない";
}

function convertCategories(
  old: OldExport,
  current: Current,
  settings: Settings,
) {
  const problems: Problem[] = [];
  const added: ImportRows["categories"] = [];
  const ids = new Map<string, string>();
  const all = [...current.categories];

  const categories = old.categories
    .filter(({ group_id }) => group_id === settings.oldGroupId)
    .toSorted((a, b) => a.sort_order - b.sort_order);
  for (const { id, type: kind, name, color, archived_at } of categories) {
    if (all.some((category) => category.id === id)) {
      ids.set(id, id);
      continue;
    }
    const key = `${kind}:${name}`;
    const checked = checkCategory({
      name: settings.categories?.[key] ?? RENAMED[key] ?? name,
      color: COLORS[color] ?? "slate",
    });
    if (!checked.ok) {
      problems.push({
        record: `${KIND_NAMES[kind]}のカテゴリ「${name}」`,
        reason: reasonsOf(checked.errors),
      });
      continue;
    }
    const same = all.find(
      (category) =>
        category.kind === kind && category.name === checked.value.name,
    );
    if (same) {
      ids.set(id, same.id);
      // 新しく足すカテゴリに表示中のものをまとめたら、表示中にする。
      const merged = added.find((category) => category.id === same.id);
      if (merged && archived_at === null) merged.hidden_at = null;
      continue;
    }
    const sortOrder =
      Math.max(
        -1,
        ...all
          .filter((category) => category.kind === kind)
          .map((category) => category.sortOrder),
      ) + 1;
    all.push({ id, kind, name: checked.value.name, sortOrder });
    ids.set(id, id);
    added.push({
      id,
      group_id: current.groupId,
      kind,
      ...checked.value,
      sort_order: sortOrder,
      hidden_at: archived_at && toIso(archived_at),
    });
  }

  for (const kind of ["expense", "income"] as const) {
    const count = all.filter((category) => category.kind === kind).length;
    if (count > CATEGORY_MAX_COUNT) {
      problems.push({
        record: `${KIND_NAMES[kind]}のカテゴリ`,
        reason: `${count}件になり、上限の${CATEGORY_MAX_COUNT}件を超える`,
      });
    }
  }
  return { problems, added, ids };
}

/** 変換できない記録が1件でもあれば、行を返さずにすべての理由を返す。 */
export function convert(
  old: OldExport,
  current: Current,
  settings: Settings,
):
  | { ok: true; rows: ImportRows; categoryIds: ReadonlyMap<string, string> }
  | { ok: false; problems: Problem[] } {
  const wrongMembers = memberProblem(old, current, settings);
  if (wrongMembers) {
    return {
      ok: false,
      problems: [{ record: "settings.json", reason: wrongMembers }],
    };
  }

  const { problems, added, ids } = convertCategories(old, current, settings);
  const rows: ImportRows = {
    categories: added,
    transactions: [],
    transactionShares: [],
    fixedCosts: [],
    fixedCostRevisions: [],
    fixedCostShares: [],
  };
  const group_id = current.groupId;
  const isTarget = (record: { id: string; group_id: string }) =>
    record.group_id === settings.oldGroupId &&
    !current.recordIds.has(record.id);
  // カテゴリの問題はもう出しているので、ここでは元の番号のまま続ける。
  const categoryIdOf = (id: string) => ids.get(id) ?? id;
  /** 二人分の負担額。負担のない人は0円にする。対応のない人がいればundefined。 */
  const sharesOf = (
    allocations: { member_id: string; amount_minor: number }[],
  ): Share[] | undefined =>
    allocations.every(({ member_id }) => settings.members[member_id])
      ? current.memberIds
          .filter((id) => Object.values(settings.members).includes(id))
          .map((memberId) => ({
            memberId,
            amount:
              allocations.find(
                ({ member_id }) => settings.members[member_id] === memberId,
              )?.amount_minor ?? 0,
          }))
      : undefined;

  const allocationsOf = Map.groupBy(
    old.transaction_allocations,
    ({ transaction_id }) => transaction_id,
  );
  for (const transaction of old.transactions.filter(isTarget)) {
    const { id, type: kind } = transaction;
    const record = `${transaction.transaction_date}の${KIND_NAMES[kind]} ${transaction.amount_minor}円（${id}）`;
    const shares = sharesOf(allocationsOf.get(id) ?? []);
    const memberId =
      settings.members[transaction.recipient_member_id ?? ""] ?? null;
    if (!shares || (kind === "income" && !memberId)) {
      problems.push({ record, reason: "メンバーの対応が決まっていない" });
      continue;
    }
    const common = {
      amount: transaction.amount_minor,
      date: transaction.transaction_date,
      categoryId: categoryIdOf(transaction.category_id),
      note: transaction.memo,
    };
    const checked = checkTransaction(
      kind === "income"
        ? { ...common, kind, memberId: memberId ?? "" }
        : // 負担額の合計を確かめるのは、カスタムのときだけになる。
          { ...common, kind, split: { method: "custom", shares } },
    );
    if (!checked.ok) {
      problems.push({ record, reason: reasonsOf(checked.errors) });
      continue;
    }
    rows.transactions.push({
      id,
      group_id,
      kind,
      member_id: kind === "income" ? memberId : null,
      category_id: common.categoryId,
      amount: common.amount,
      date: common.date,
      split_method: kind === "income" ? null : methodOf(shares),
      note: common.note,
      created_at: toIso(transaction.created_at),
    });
    if (kind === "income") continue;
    for (const { memberId: member_id, amount } of shares) {
      rows.transactionShares.push({
        group_id,
        transaction_id: id,
        member_id,
        amount,
      });
    }
  }

  const fixedAllocationsOf = Map.groupBy(
    old.recurring_transaction_allocations,
    ({ recurring_transaction_id }) => recurring_transaction_id,
  );
  for (const cost of old.recurring_transactions.filter(isTarget)) {
    // LifeLogの固定費は支出だけなので、固定の収入は移さない。
    if (cost.type === "income") continue;
    const { id } = cost;
    const record = `固定費「${cost.name}」（${id}）`;
    const shares = sharesOf(fixedAllocationsOf.get(id) ?? []);
    if (!shares) {
      problems.push({ record, reason: "メンバーの対応が決まっていない" });
      continue;
    }
    const startMonth = cost.start_month.slice(0, 7);
    const endMonth = cost.end_month?.slice(0, 7) ?? null;
    const checked = checkFixedCost({
      name: cost.name,
      amount: cost.amount_minor,
      categoryId: categoryIdOf(cost.category_id),
      split: { method: "custom", shares },
      dayOfMonth: cost.day_of_month,
      startMonth,
    });
    const checkedEnd = checkFixedCostEnd({ endMonth });
    if (!checked.ok || !checkedEnd.ok) {
      const errors = [checked, checkedEnd].flatMap((result) =>
        result.ok ? [] : result.errors,
      );
      problems.push({ record, reason: reasonsOf(errors) });
      continue;
    }
    const revision_id = stableId(`${id}:revision`);
    rows.fixedCosts.push({
      id,
      group_id,
      name: cost.name,
      end_month: endMonth,
    });
    rows.fixedCostRevisions.push({
      id: revision_id,
      group_id,
      fixed_cost_id: id,
      effective_month: startMonth,
      amount: cost.amount_minor,
      category_id: categoryIdOf(cost.category_id),
      split_method: methodOf(shares),
      day_of_month: cost.day_of_month,
    });
    for (const { memberId: member_id, amount } of shares) {
      rows.fixedCostShares.push({ group_id, revision_id, member_id, amount });
    }
  }

  return problems.length > 0
    ? { ok: false, problems }
    : { ok: true, rows, categoryIds: ids };
}

import type { Group } from "@lifelog/contract";
import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import { Chevron } from "../../components/chevron";
import { errorId, FieldError } from "../../components/form-row";
import type {
  CategoryChoice,
  CategoryGridProps,
} from "../../lib/category-choice";
import { categoryColors } from "../../lib/category-colors";
import { cn } from "../../lib/cn";
import { hasFailed } from "../../lib/query-client";
import { frequentCategoriesQuery } from "./category-queries";

/** 「すべて」と合わせて、4列2段になる数。 */
const COUNT = 7;
/** 1行に収まる文字数。これより長い名前は、小さくして折り返す。 */
const SHORT_NAME = 4;

const cellClass = "flex min-h-11 items-center justify-center rounded-[10px]";

/** よく使うカテゴリを並べて、1回で選べるようにした欄。ほかのものは「すべて」から選ぶ。 */
export function CategoryGrid({
  group,
  kind,
  id,
  value,
  error,
  readOnly,
  onSelect,
  onOpenAll,
  allRef,
}: CategoryGridProps & { group: Group }) {
  const query = useQuery(frequentCategoriesQuery(group.id, kind));
  const radioName = useId();
  const shown = withSelected(query.data?.categories ?? [], value);
  const loading = query.isPending && !hasFailed(query);

  return (
    <div className="border-b border-line pt-2.5 pb-3">
      <fieldset
        name="categoryId"
        className="min-w-0"
        aria-describedby={error && errorId(id)}
        aria-disabled={readOnly || undefined}
        data-invalid={error ? "" : undefined}
      >
        <legend className="pb-2 text-xs text-sub">カテゴリ</legend>
        {/* 幅320pxでも4列に並べ、文字を大きくしたときは列を減らす。 */}
        <div className="grid grid-cols-[repeat(auto-fill,minmax(max(3.5rem,21%),1fr))] gap-2">
          {/* 読み込んだときに下の欄が動かないように、枠だけを先に出す。 */}
          {loading &&
            Array.from({ length: COUNT - shown.length }, (_, index) => (
              <div
                // biome-ignore lint/suspicious/noArrayIndexKey: 中身のない枠で、並びも変わらない
                key={index}
                className={cn(cellClass, "bg-surface")}
              />
            ))}
          {shown.map((category) => (
            <CategoryTile
              key={category.id}
              radioName={radioName}
              category={category}
              selected={category.id === value?.id}
              onSelect={() => onSelect(category)}
            />
          ))}
          <button
            ref={allRef}
            type="button"
            aria-label="すべてのカテゴリ"
            aria-haspopup="dialog"
            aria-disabled={readOnly || undefined}
            onClick={() => {
              if (!readOnly) onOpenAll();
            }}
            className={cn(
              cellClass,
              "cursor-pointer gap-1.5 bg-surface text-[0.8125rem] font-medium text-sub focus-visible:outline-2 focus-visible:outline-link",
            )}
          >
            すべて
            <Chevron />
          </button>
        </div>
      </fieldset>
      {error && (
        <div className="-mb-2.5 pt-2">
          <FieldError id={id} error={error} />
        </div>
      )}
    </div>
  );
}

/** 並んでいないものを選んでいたら、最後の枠に入れる。 */
function withSelected(
  frequent: CategoryChoice[],
  selected: CategoryChoice | null,
): CategoryChoice[] {
  if (!selected || frequent.some(({ id }) => id === selected.id)) {
    return frequent;
  }
  return [...frequent.slice(0, COUNT - 1), selected];
}

function CategoryTile({
  radioName,
  category: { id, name, color },
  selected,
  onSelect,
}: {
  radioName: string;
  category: CategoryChoice;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <label className="relative flex min-w-0">
      <input
        type="radio"
        name={radioName}
        value={id}
        checked={selected}
        onChange={onSelect}
        className="peer absolute inset-0 cursor-pointer appearance-none outline-none"
      />
      {/* iOS 27のSafariは、:checkedが変わっても隣の要素を描き直さないことがある。
          選んだ印は、値から決める。 */}
      <span
        className={cn(
          cellClass,
          "pointer-events-none relative min-w-0 flex-1 gap-1.5 border px-1 py-1 text-[0.8125rem]/tight peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-link",
          // 見分けられるように、長い名前も省略しない。
          [...name].length > SHORT_NAME && "gap-1 text-[0.6875rem]/tight",
          // 枠を太くすると中身がずれるので、足りない0.5pxは内側に描く。
          selected
            ? "border-link bg-selected font-bold text-selected-ink inset-ring-[0.5px] inset-ring-link"
            : "border-line font-medium",
        )}
      >
        <span
          className={cn(
            "size-2.5 shrink-0 rounded-full",
            categoryColors[color].dot,
          )}
        />
        <span className="min-w-0 wrap-anywhere">{name}</span>
      </span>
    </label>
  );
}

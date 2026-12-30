import { ASSET_KINDS, type AssetRecord, type Group } from "@lifelog/contract";
import { FieldError, invalidProps } from "../../components/form-row";
import { cn } from "../../lib/cn";
import { useYenInput } from "../../lib/use-yen-input";
import { formatSignedYen, formatYen, parseYen } from "../../lib/yen";
import { accountOwner, assetKinds, kindColor } from "./asset-kinds";
import {
  type RecordEdits,
  type RecordErrors,
  type RecordRow,
  typedAmount,
} from "./record-values";

type Props = {
  /** 入力欄の理由の要素のもとになるid。 */
  id: string;
  rows: RecordRow[];
  group: Group;
  edits: RecordEdits;
  errors: RecordErrors;
  readOnly: boolean;
  onEdit: (accountId: string, amount: string) => void;
};

const UNSAVED = "この月は未記録";

/** 種類ごとに分けた、口座の金額の入力欄。 */
export function RecordRows({ rows, ...props }: Props) {
  return ASSET_KINDS.map((kind) => {
    const ofKind = rows.filter(({ account }) => account.kind === kind);
    if (ofKind.length === 0) return null;
    return (
      <fieldset key={kind} className="min-w-0 pt-4">
        <legend className="contents">
          <span className="flex items-center gap-1.5 pb-1 text-xs font-bold text-sub">
            <span
              aria-hidden="true"
              className={cn("size-2.5 rounded-[3px]", kindColor(kind))}
            />
            {assetKinds[kind].label}
          </span>
        </legend>
        {ofKind.map((row) => (
          <AmountRow key={row.account.id} row={row} {...props} />
        ))}
      </fieldset>
    );
  });
}

function AmountRow({
  id: formId,
  row,
  group,
  edits,
  errors,
  readOnly,
  onEdit,
}: Omit<Props, "rows"> & { row: RecordRow }) {
  const { account, before } = row;
  const id = `${formId}-${account.id}`;
  const error = errors[account.id];
  const text = typedAmount(row, edits);
  const amount = parseYen(text);
  const change =
    amount === undefined || before === undefined ? 0 : amount - before;
  // 前の記録から変わった口座が、ひと目でわかるようにする。
  const isSame = amount !== undefined && amount === before && !row.isUnsaved;
  const owner = accountOwner(account, group);
  return (
    <div>
      <label className="flex min-h-12 cursor-text items-center gap-2 py-[5px]">
        {/* 幅が足りなければ、差を名前の下に送る。 */}
        <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2">
          <span className="min-w-0 flex-[1_1_5em] text-sm/5 wrap-anywhere">
            {account.name}
            <span className="block text-[11px]/4 text-sub">{owner}</span>
          </span>
          <span
            aria-hidden="true"
            className="text-xs whitespace-nowrap text-sub tabular-nums"
          >
            {change !== 0 && formatSignedYen(change)}
          </span>
          {row.isUnsaved && (
            <span aria-hidden="true" className="text-xs text-sub">
              {UNSAVED}
            </span>
          )}
        </span>
        <span
          className={cn(
            "flex h-[38px] w-[168px] shrink-0 items-center justify-end rounded-lg border px-2 focus-within:outline-2 focus-within:outline-link",
            isSame
              ? "border-gray-300 bg-surface text-sub"
              : "border-ink bg-white font-bold",
            error && "border-danger text-danger",
          )}
        >
          <span aria-hidden="true">￥</span>
          <input
            // 差は見た目だけなので、読み上げるのは名前と金額にする。
            aria-label={[account.name, owner, row.isUnsaved && UNSAVED]
              .filter(Boolean)
              .join(" ")}
            // 中身に合わせて幅を変えられないブラウザでも、記号から離れすぎないようにする。
            size={Math.max(text.length, 1)}
            value={text}
            readOnly={readOnly}
            placeholder={row.isOptional ? "なし" : undefined}
            // 16px未満にすると、iOSは入力のときに画面を拡大する。
            className="field-sizing-content min-w-4 bg-transparent text-right text-base tabular-nums outline-none placeholder:font-normal placeholder:text-sub"
            {...invalidProps(id, error)}
            {...useYenInput((amount) => onEdit(account.id, amount))}
          />
        </span>
      </label>
      <FieldError id={id} error={error} />
    </div>
  );
}

/** 入力した金額の合計と、1つ前の記録の合計との差。 */
export function RecordTotal({
  rows,
  edits,
  previous,
}: {
  rows: RecordRow[];
  edits: RecordEdits;
  previous?: { label: string; record: AssetRecord };
}) {
  const total = rows.reduce(
    (sum, row) => sum + (parseYen(typedAmount(row, edits)) ?? 0),
    0,
  );
  return (
    <div className="-mx-1 mt-5 flex flex-wrap items-baseline justify-between gap-x-3 rounded-[10px] bg-surface px-3.5 py-2.5 tabular-nums">
      <span className="text-sm">合計</span>
      <span className="ml-auto text-right">
        <output className="block text-lg/7 font-bold">
          {formatYen(total)}
        </output>
        {previous && (
          <span className="block text-xs/5 text-sub">
            {previous.label}より{" "}
            {formatSignedYen(
              total -
                previous.record.balances.reduce(
                  (sum, { amount }) => sum + amount,
                  0,
                ),
            )}
          </span>
        )}
      </span>
    </div>
  );
}

import type {
  Budget,
  CategoriesResponse,
  Category,
  Group,
  YearMonth,
} from "@lifelog/contract";
import { type UseQueryResult, useQuery } from "@tanstack/react-query";
import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { CategoryLabel } from "../../components/category-label";
import { CancelButton, SaveButton } from "../../components/form-header";
import { FieldError, invalidProps } from "../../components/form-row";
import { ItemLoading } from "../../components/item-placeholders";
import { ReloadErrorNotice } from "../../components/load-error";
import { Screen } from "../../components/screen";
import { SubHeader } from "../../components/sub-header";
import { ApiError } from "../../lib/api-client";
import type { CategoryPickerSlot } from "../../lib/category-choice";
import { cn } from "../../lib/cn";
import { hasFailed, refetchAll } from "../../lib/query-client";
import { ignoreRepeatedTap } from "../../lib/use-repeated-tap";
import { useYenInput } from "../../lib/use-yen-input";
import { formatYen } from "../../lib/yen";
import {
  type BudgetErrors,
  budgetInput,
  changeNote,
  parseBudget,
  typedTotal,
} from "./budget-form-values";
import { budgetsQuery, useSaveBudget } from "./budget-queries";

type Props = {
  group: Group;
  /** この月から先の予算を決める。 */
  month: YearMonth;
  /** 支出のカテゴリの一覧。 */
  categoriesQuery: UseQueryResult<CategoriesResponse>;
  categoryPicker: CategoryPickerSlot;
  onClose: () => void;
  onSaved: () => void;
};

/** 予算を決める画面。 */
export function EditBudgetScreen({
  group,
  month,
  categoriesQuery,
  categoryPicker,
  onClose,
  onSaved,
}: Props) {
  const formId = useId();
  const query = useQuery(budgetsQuery(group.id));
  const save = useSaveBudget(group.id, month);
  const queries = [query, categoriesQuery];
  const isReady = query.data && categoriesQuery.data;

  return (
    <Screen className="px-5 pt-1 pb-4">
      <SubHeader
        title="予算を決める"
        leading={<CancelButton onCancel={onClose} />}
        action={
          isReady && (
            <SaveButton
              form={formId}
              saving={save.isPending || save.isSuccess}
            />
          )
        }
      />
      {query.data && categoriesQuery.data ? (
        <BudgetForm
          id={formId}
          budgets={query.data.budgets}
          month={month}
          categories={categoriesQuery.data.categories}
          categoryPicker={categoryPicker}
          save={save}
          onConflict={() => void categoriesQuery.refetch()}
          onSaved={onSaved}
        />
      ) : (
        <ItemLoading
          failureMessage="予算を読み込めませんでした"
          failed={queries.some(hasFailed)}
          retrying={queries.some(({ isFetching }) => isFetching)}
          onRetry={() => refetchAll(queries.filter(({ data }) => !data))}
        />
      )}
      <ReloadErrorNotice queries={queries} />
    </Screen>
  );
}

const isConflict = (error: unknown) =>
  error instanceof ApiError && error.code === "version_conflict";

type FormProps = {
  id: string;
  budgets: Budget[];
  month: YearMonth;
  /** 並び順のすべて。非表示のものも含む。 */
  categories: Category[];
  categoryPicker: CategoryPickerSlot;
  save: ReturnType<typeof useSaveBudget>;
  /** 使えないカテゴリがあると断られた。 */
  onConflict: () => void;
  onSaved: () => void;
};

function BudgetForm({
  id,
  budgets,
  month,
  categories,
  categoryPicker,
  save,
  onConflict,
  onSaved,
}: FormProps) {
  const form = useRef<HTMLFormElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const [saved] = useState(() => budgets);
  const [values, setValues] = useState(() => budgetInput(budgets, month));
  const [errors, setErrors] = useState<BudgetErrors>({ rows: {} });
  // 選ぶ画面を閉じた後に、足したカテゴリの金額の欄へ移る。
  const added = useRef<string>(undefined);
  // 描き直すまで保存中とわからないので、続けて押された分はここで防ぐ。
  const sending = useRef(false);
  const readOnly = save.isPending || save.isSuccess;

  const byId = new Map(categories.map((category) => [category.id, category]));
  // 開いている間に削除されたカテゴリの行は、出さずに外す。
  const input = {
    ...values,
    rows: values.rows.filter(({ categoryId }) => byId.has(categoryId)),
  };
  const budgeted = new Set(input.rows.map(({ categoryId }) => categoryId));
  const buffered = categories.filter(
    (category) => !category.hidden && !budgeted.has(category.id),
  );
  const fieldId = (categoryId: string) => `${id}-${categoryId}`;

  // 送った後に変えた分は、保存されずに消えてしまう。
  const change = (update: (current: typeof values) => typeof values) => {
    if (!sending.current) setValues(update);
  };

  const submit = () => {
    if (sending.current) return;
    const parsed = parseBudget(input);
    if (parsed.errors) {
      flushSync(() => setErrors(parsed.errors));
      form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
      return;
    }
    setErrors({ rows: {} });
    sending.current = true;
    save.mutate(parsed.draft, {
      onSuccess: () => onSaved(),
      onError: (error) => {
        sending.current = false;
        if (isConflict(error)) onConflict();
      },
    });
  };

  return (
    <>
      <form
        id={id}
        ref={form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {save.isError && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {isConflict(save.error)
              ? "カテゴリが変わっています。内容を確かめて、もう一度保存してください"
              : "保存できませんでした。もう一度お試しください"}
          </p>
        )}
        <div className="-mx-1 mt-1.5 flex min-h-18 flex-wrap items-center justify-between gap-x-3 rounded-xl bg-ink px-4 py-2 text-white">
          <span className="text-sm">月の予算</span>
          <span className="ml-auto text-right">
            <output className="block text-[26px]/8 font-bold tabular-nums">
              {formatYen(typedTotal(input))}
            </output>
            <span className="block text-[11px]/4 text-white/80">
              下の金額の合計
            </span>
          </span>
        </div>
        <fieldset className="min-w-0 pt-4">
          <legend className="contents">
            <span className="block pb-1 text-xs font-bold text-sub">
              予算を付けるカテゴリ
            </span>
          </legend>
          {input.rows.map(({ categoryId, amount }) => {
            const category = byId.get(categoryId);
            return (
              category && (
                <AmountRow
                  key={categoryId}
                  id={fieldId(categoryId)}
                  category={category}
                  amount={amount}
                  error={errors.rows[categoryId]}
                  readOnly={readOnly}
                  onChange={(amount) => {
                    change((current) => ({
                      ...current,
                      rows: current.rows.map((row) =>
                        row.categoryId === categoryId
                          ? { ...row, amount }
                          : row,
                      ),
                    }));
                    setErrors(
                      ({ rows: { [categoryId]: _, ...rows }, buffer }) => ({
                        rows,
                        buffer,
                      }),
                    );
                  }}
                  onRemove={() => {
                    change((current) => ({
                      ...current,
                      rows: current.rows.filter(
                        (row) => row.categoryId !== categoryId,
                      ),
                    }));
                    // 押したボタンは消える。
                    addButton.current?.focus();
                  }}
                />
              )
            );
          })}
        </fieldset>
        <button
          ref={addButton}
          type="button"
          aria-haspopup="dialog"
          // 保存の答えが届くと画面を閉じるので、その間に選び始められないようにする。
          aria-disabled={readOnly || undefined}
          onClick={() => {
            if (!sending.current) categoryPicker.open();
          }}
          className="min-h-11 cursor-pointer text-sm font-medium text-link aria-disabled:cursor-default aria-disabled:opacity-50"
        >
          ＋ カテゴリを追加
        </button>
        <div className="-mx-5 mt-1 h-2 bg-surface" />
        <div className="pt-2">
          <AmountRow
            id={`${id}-buffer`}
            amount={values.buffer}
            error={errors.buffer}
            readOnly={readOnly}
            onChange={(buffer) => {
              change((current) => ({ ...current, buffer }));
              setErrors(({ rows }) => ({ rows }));
            }}
          />
          <p className="pt-1 text-xs/5 text-sub">
            予算を付けていないカテゴリの支出を受け止めます。
          </p>
          {buffered.length > 0 && (
            <p className="text-xs/5 wrap-anywhere">
              今は {buffered.map(({ name }) => name).join("、")}
            </p>
          )}
        </div>
        <p className="-mx-1 mt-4 rounded-[10px] bg-surface px-3.5 py-2.5 text-xs/5 text-pretty">
          {changeNote(saved, month)}
        </p>
      </form>
      {/* カテゴリを追加するフォームも入るので、このフォームの外に置く。
          ポータルでも、中に置くと、送信がこのフォームまで届く。 */}
      {categoryPicker.isOpen &&
        categoryPicker.render({
          kind: "expense",
          selected: null,
          saved: null,
          excluded: [...budgeted],
          onSelect: (category) => {
            if (category) {
              added.current = category.id;
              change((current) => ({
                ...current,
                rows: [
                  ...current.rows.filter(
                    ({ categoryId }) => categoryId !== category.id,
                  ),
                  { categoryId: category.id, amount: "" },
                ],
              }));
            }
            categoryPicker.close();
          },
          onClose: categoryPicker.close,
          onReturnFocus: () => {
            const input =
              added.current && document.getElementById(fieldId(added.current));
            added.current = undefined;
            (input || addButton.current)?.focus();
          },
        })}
    </>
  );
}

/** 名前と金額の入力欄。カテゴリを省略すると、外せないバッファの行になる。 */
function AmountRow({
  id,
  category,
  amount,
  error,
  readOnly,
  onChange,
  onRemove,
}: {
  id: string;
  category?: Category;
  amount: string;
  error?: string;
  readOnly: boolean;
  onChange: (amount: string) => void;
  onRemove?: () => void;
}) {
  const name = category?.name ?? "バッファ";
  return (
    <div>
      <div className="flex min-h-[50px] items-center gap-1">
        <label className="flex min-w-0 flex-1 cursor-text items-center gap-2 py-[5px]">
          <span className="min-w-0 flex-1 text-sm/5">
            {category ? (
              <CategoryLabel category={category} />
            ) : (
              <span className="flex items-center gap-2 font-medium">
                <span className="size-3 shrink-0 rounded-full border-2 border-sub" />
                {name}
              </span>
            )}
          </span>
          <span
            className={cn(
              "flex h-10 w-[130px] shrink-0 items-center justify-end rounded-lg border border-gray-300 bg-white px-3 text-sm font-bold focus-within:outline-2 focus-within:outline-link",
              error && "border-danger text-danger",
            )}
          >
            <span aria-hidden="true">￥</span>
            <input
              id={id}
              aria-label={`${name}の予算`}
              // 中身に合わせて幅を変えられないブラウザでも、記号から離れすぎないようにする。
              size={Math.max(amount.length, 1)}
              value={amount}
              readOnly={readOnly}
              placeholder="0"
              // 16px未満にすると、iOSは入力のときに画面を拡大する。
              className="field-sizing-content min-w-4 bg-transparent text-right text-base tabular-nums outline-none placeholder:font-normal placeholder:text-sub"
              {...invalidProps(id, error)}
              {...useYenInput(onChange)}
            />
          </span>
        </label>
        {/* ボタンのない行も、入力欄の右端をそろえる。 */}
        <span className="-mr-3 flex size-11 shrink-0">
          {onRemove && (
            <button
              type="button"
              aria-label={`${name}の予算を外す`}
              aria-disabled={readOnly || undefined}
              onClick={(event) => {
                // 次の行が、同じ場所に上がってくる。
                ignoreRepeatedTap(event);
                onRemove();
              }}
              className="flex size-11 cursor-pointer items-center justify-center text-sub"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 10 10"
                className="size-2.5 overflow-visible fill-none stroke-current stroke-[1.5] [stroke-linecap:round]"
              >
                <path d="M0 0L10 10M10 0L0 10" />
              </svg>
            </button>
          )}
        </span>
      </div>
      <FieldError id={id} error={error} />
    </div>
  );
}

import {
  CATEGORY_COLORS,
  type CategoryColor,
  type CategoryDraft,
  type CategoryKind,
  updateCategoryRequestSchema,
} from "@lifelog/contract";
import { errorId } from "../../components/form-row";
import { TextField } from "../../components/text-field";
import { CheckMark } from "../../components/ui/checkbox";
import { type SaveDraft, useDraftForm } from "../../components/use-draft-form";
import { categoryColors } from "../../lib/category-colors";
import { cn } from "../../lib/cn";
import { parseDraft } from "../../lib/parse-draft";
import { kindTexts } from "./category-kinds";

const colorNames: Record<CategoryColor, string> = {
  red: "赤",
  orange: "オレンジ",
  amber: "黄土",
  lime: "黄緑",
  green: "緑",
  teal: "青緑",
  sky: "水色",
  blue: "青",
  violet: "紫",
  fuchsia: "赤紫",
  pink: "ピンク",
  slate: "グレー",
  peach: "桃",
  yellow: "黄",
  spring: "若草",
  mint: "ミント",
  aqua: "明るい水色",
  lavender: "ラベンダー",
  wine: "えんじ",
  brown: "茶",
  olive: "オリーブ",
  forest: "深緑",
  navy: "紺",
  charcoal: "黒",
};

type Props = {
  /** 保存ボタンのformに渡すid。1つの画面にほかのフォームがあれば、違う値にする。 */
  id: string;
  kind: CategoryKind;
  initialValues: CategoryDraft;
  onSave: SaveDraft<CategoryDraft>;
};

/** 名前と色だけのフォーム。見出しと保存ボタンは、使う側で置く。 */
export function CategoryForm({ id, kind, initialValues, onSave }: Props) {
  const {
    values,
    errors,
    readOnly,
    change,
    fieldId,
    errorOf,
    formProps,
    failure,
  } = useDraftForm({
    id,
    initialValues,
    parse: (values: CategoryDraft) =>
      parseDraft(updateCategoryRequestSchema, values),
    onSave,
  });
  const noteId = `${fieldId("color")}-note`;

  return (
    <form {...formProps}>
      {failure}
      <div className="mt-1.5">
        <TextField
          label="名前"
          name="name"
          autoComplete="off"
          value={values.name}
          readOnly={readOnly}
          error={errors.name}
          className="pt-0.5 pb-3"
          onChange={({ target }) =>
            change((current) => ({ ...current, name: target.value }), "name")
          }
        />
      </div>
      <fieldset
        className="mt-3 min-w-0"
        aria-describedby={cn(noteId, errors.color && errorId(fieldId("color")))}
        aria-disabled={readOnly || undefined}
        data-invalid={errors.color ? "" : undefined}
      >
        <legend className="text-xs text-sub">色</legend>
        <div className="mt-2 grid grid-cols-6 gap-y-3">
          {CATEGORY_COLORS.map((color) => (
            <label
              key={color}
              className="relative flex h-12 w-full max-w-12 items-center justify-center"
            >
              <input
                type="radio"
                name="color"
                value={color}
                aria-label={colorNames[color]}
                checked={values.color === color}
                onChange={() =>
                  change((current) => ({ ...current, color }), "color")
                }
                className="peer absolute inset-0 cursor-pointer touch-manipulation appearance-none outline-none"
              />
              {/* 選んだ印の輪は、押せる範囲より外に出す。 */}
              <span className="pointer-events-none absolute size-[52px] rounded-full border-2 border-transparent outline-offset-2 peer-checked:border-ink peer-focus-visible:outline-2 peer-focus-visible:outline-link" />
              <span
                className={cn(
                  "pointer-events-none relative flex size-10 items-center justify-center rounded-full",
                  categoryColors[color].dot,
                  values.color === color
                    ? categoryColors[color].check
                    : "text-transparent",
                )}
              >
                <CheckMark className="h-2.5 w-3.5" />
              </span>
            </label>
          ))}
        </div>
        {errorOf("color")}
      </fieldset>
      <p id={noteId} className="mt-4 text-xs text-sub">
        {kindTexts[kind].colorNote}
      </p>
    </form>
  );
}

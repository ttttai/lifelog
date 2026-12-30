import { cn } from "../lib/cn";

/** FormRowの右に置く入力欄の見た目。16px未満にすると、iOSは入力のときに画面を拡大する。 */
export const inputClass =
  "min-h-11 min-w-0 rounded-sm bg-transparent text-right text-base font-medium placeholder:font-normal placeholder:text-sub focus-visible:outline-2 focus-visible:outline-link aria-invalid:text-danger";

/**
 * 日付と時刻の入力欄の見た目。iOSは、標準のままだと枠が付き、中央に寄る。
 * 幅が足りないと値が黙って切れるので、文字を大きくしても、1行の幅に収まるように抑える。
 */
export const pickerClass = cn(
  inputClass,
  "appearance-none text-[min(1rem,8.5vw)]/normal [&::-webkit-date-and-time-value]:text-right",
);

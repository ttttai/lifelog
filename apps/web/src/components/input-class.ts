import { cn } from "../lib/cn";

/** FormRowの右に置く入力欄の見た目。16px未満にすると、iOSは入力のときに画面を拡大する。 */
export const inputClass =
  "min-h-11 min-w-0 rounded-sm bg-transparent text-right text-base font-medium outline-none placeholder:font-normal placeholder:text-faint focus-visible:outline-2 focus-visible:outline-link aria-invalid:text-danger";

/** 日付と時刻の入力欄の見た目。iOSは、標準のままだと枠が付き、中央に寄る。 */
export const pickerClass = cn(
  inputClass,
  "appearance-none [&::-webkit-date-and-time-value]:text-right",
);

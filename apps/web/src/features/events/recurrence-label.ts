import type { Event, Recurrence } from "@lifelog/contract";

export const recurrenceLabels: Record<Recurrence, string> = {
  none: "なし",
  daily: "毎日",
  weekly: "毎週",
  monthly: "毎月",
  yearly: "毎年",
};

export function recurrenceLabel({
  recurrence,
  recurrenceUntil,
}: Pick<Event, "recurrence" | "recurrenceUntil">): string {
  const label = recurrenceLabels[recurrence];
  if (!recurrenceUntil) return label;
  const [year, month, day] = recurrenceUntil.split("-").map(Number);
  return `${label}・${year}年${month}月${day}日まで`;
}

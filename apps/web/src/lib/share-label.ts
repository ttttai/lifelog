/** 合計に占める割合。残りがあるのに100%、金額があるのに0%とは出さない。 */
export function shareLabel(amount: number, total: number): string {
  if (amount === 0) return "0%";
  const percent = (amount / total) * 100;
  if (percent < 1) return "1%未満";
  return `${amount < total ? Math.min(Math.round(percent), 99) : 100}%`;
}

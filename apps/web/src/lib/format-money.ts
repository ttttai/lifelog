export const formatYen = (amount: number) =>
  `￥${amount.toLocaleString("en-US")}`;

/** 収支のように向きがある金額。0には符号を付けない。 */
export function formatSignedYen(amount: number) {
  if (amount === 0) return formatYen(0);
  return `${amount > 0 ? "＋" : "−"}${formatYen(Math.abs(amount))}`;
}

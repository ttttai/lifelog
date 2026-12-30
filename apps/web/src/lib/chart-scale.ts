/** 目盛り。0から、一番大きい金額以上まで、きりのよい間隔で並べる。 */
export function axisTicks(max: number): number[] {
  const MAX_INTERVALS = 4;
  let unit = 1;
  for (;;) {
    for (const step of [unit, unit * 2, unit * 5]) {
      const count = Math.max(Math.ceil(max / step), 1);
      if (count <= MAX_INTERVALS) {
        return Array.from({ length: count + 1 }, (_, i) => i * step);
      }
    }
    unit *= 10;
  }
}

const MAN = 10_000;
const OKU = 100_000_000;

/** 目盛りの名前。1万円以上は「万」、1億円以上は「億」で書く。 */
export function axisLabel(amount: number): string {
  if (amount >= OKU) return `${(amount / OKU).toLocaleString("en-US")}億`;
  if (amount >= MAN) return `${(amount / MAN).toLocaleString("en-US")}万`;
  return amount.toLocaleString("en-US");
}

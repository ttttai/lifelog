export const formatYen = (amount: number) =>
  `￥${amount.toLocaleString("en-US")}`;

/** 収支のように向きがある金額。0には符号を付けない。 */
export function formatSignedYen(amount: number) {
  if (amount === 0) return formatYen(0);
  return `${amount > 0 ? "＋" : "−"}${formatYen(Math.abs(amount))}`;
}

/** 全角の数字を半角にし、空白、カンマ、円の記号を取り除く。 */
const normalize = (text: string) =>
  text
    .replace(/[０-９]/g, (digit) =>
      String.fromCharCode(digit.charCodeAt(0) - 0xfee0),
    )
    .replace(/[\s,，、¥￥円]/g, "");

const isDigits = (text: string) => /^\d+$/.test(text);

/** 入力された金額を読む。符号や小数のように、円の整数でないものはundefined。 */
export function parseYen(text: string): number | undefined {
  const digits = normalize(text);
  if (!isDigits(digits)) return undefined;
  // 桁が多すぎて無限大になると、整数でないという理由になってしまう。
  return Math.min(Number(digits), Number.MAX_SAFE_INTEGER);
}

/**
 * 入力中の金額をカンマで区切る。caretは、左にある数字の数が変わらない位置に移す。
 * 金額として読めなければ、打ったまま返す。
 */
export function formatTypedYen(text: string, caret: number) {
  const digits = normalize(text);
  if (!isDigits(digits)) return { text, caret };
  // 先頭の数字を打ち直す途中で消えないように、頭の0も残す。
  const grouped = digits.replace(/\B(?=(\d{3})+$)/g, ",");
  let left = normalize(text.slice(0, caret)).length;
  let position = 0;
  while (left > 0) {
    if (grouped[position] !== ",") left -= 1;
    position += 1;
  }
  return { text: grouped, caret: position };
}

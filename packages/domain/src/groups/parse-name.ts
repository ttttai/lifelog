export type ParsedName =
  { ok: true; value: string } | { ok: false; reason: "empty" | "too_long" };

// 前後の空白（全角を含む）を除き、コードポイントで数える。
export function parseName(input: string, maxLength: number): ParsedName {
  const value = input.trim();
  if (value === "") return { ok: false, reason: "empty" };
  if ([...value].length > maxLength) return { ok: false, reason: "too_long" };
  return { ok: true, value };
}

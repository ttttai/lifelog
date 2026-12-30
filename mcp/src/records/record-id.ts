import { createHash, randomUUID } from "node:crypto";

export type RecordKind = "event" | "todo" | "transaction" | "fixed_cost";

// 変えると、登録済みの記録を見分けられなくなる。
const NAMESPACE = "7c0b5b0e-3f0c-4f5e-9a53-5d2f1c8e6a17";

/** 元の番号から、いつも同じ記録の番号（UUIDのバージョン5）を作る。なければ毎回新しくする。 */
export function recordId(
  groupId: string,
  kind: RecordKind,
  sourceId: string | undefined,
): string {
  if (sourceId === undefined) return randomUUID();
  const bytes = createHash("sha1")
    .update(Buffer.from(NAMESPACE.replaceAll("-", ""), "hex"))
    .update(`${groupId}:${kind}:${sourceId}`)
    .digest()
    .subarray(0, 16);
  bytes.writeUInt8((bytes.readUInt8(6) & 0x0f) | 0x50, 6);
  bytes.writeUInt8((bytes.readUInt8(8) & 0x3f) | 0x80, 8);
  return bytes
    .toString("hex")
    .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

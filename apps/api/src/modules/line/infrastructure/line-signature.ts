import type { VerifyLineSignature } from "../application/verify-line-signature";

export function createLineSignatureVerifier(
  channelSecret: string | undefined,
): VerifyLineSignature {
  // 空の鍵の署名は、誰でも作れる。
  if (!channelSecret) return async () => false;
  return async (body, signature) => {
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(channelSecret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    return crypto.subtle.verify("HMAC", key, fromBase64(signature), body);
  };
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  try {
    return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
  } catch {
    // 読めない署名は、どの本文とも合わない。
    return new Uint8Array();
  }
}

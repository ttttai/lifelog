import { vi } from "vitest";
import { type SendOptions, send } from "./send";

// Cloudflare Accessの代わりに、テスト用の鍵で署名する。
export const PUBLIC_ORIGIN = "https://lifelog.example.workers.dev";
export const TEAM = "team";
export const AUD = "test-aud";
const KEY_ID = "test-key";
const ALGORITHM = {
  name: "RSASSA-PKCS1-v1_5",
  modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]),
  hash: "SHA-256",
};

const newKey = async () =>
  (await crypto.subtle.generateKey(ALGORITHM, true, [
    "sign",
    "verify",
  ])) as CryptoKeyPair;
const accessKey = await newKey();
const otherKey = await newKey();

const encode = (value: string | ArrayBuffer) =>
  btoa(
    typeof value === "string"
      ? value
      : String.fromCharCode(...new Uint8Array(value)),
  )
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

export type Claims = {
  email?: unknown;
  iss?: string;
  aud?: string[];
  expiresIn?: number;
  otherKey?: boolean;
};

export async function signToken(claims: Claims = {}) {
  const now = Math.floor(Date.now() / 1000);
  const header = encode(JSON.stringify({ alg: "RS256", kid: KEY_ID }));
  const payload = encode(
    JSON.stringify({
      email: "email" in claims ? claims.email : "user1@example.com",
      iss: claims.iss ?? `https://${TEAM}.cloudflareaccess.com`,
      aud: claims.aud ?? [AUD],
      iat: now,
      exp: now + (claims.expiresIn ?? 3600),
    }),
  );
  const { privateKey } = claims.otherKey ? otherKey : accessKey;
  const signature = await crypto.subtle.sign(
    ALGORITHM.name,
    privateKey,
    new TextEncoder().encode(`${header}.${payload}`),
  );
  return `${header}.${payload}.${encode(signature)}`;
}

/** Accessの公開鍵の取得だけを差し替える。呼ばれたURLを数えられるように、モックを返す。 */
export function mockAccessCerts(status = 200) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    if (
      !/^https:\/\/[\w-]+\.cloudflareaccess\.com\/cdn-cgi\/access\/certs$/.test(
        String(input),
      )
    ) {
      throw new Error(`想定していない通信です: ${input}`);
    }
    const key = (await crypto.subtle.exportKey(
      "jwk",
      accessKey.publicKey,
    )) as JsonWebKey;
    return Response.json({ keys: [{ ...key, kid: KEY_ID }] }, { status });
  });
}

/** 公開した環境と同じ条件で呼ぶ。accessで設定とトークンを変えられる。 */
export async function sendPublic(path: string, options: SendOptions = {}) {
  return send(path, {
    origin: PUBLIC_ORIGIN,
    localLogin: null,
    ...options,
    access: {
      teamName: TEAM,
      aud: AUD,
      token: await signToken(),
      ...options.access,
    },
  });
}

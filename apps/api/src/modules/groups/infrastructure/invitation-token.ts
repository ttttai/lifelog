import type { InvitationTokens } from "../application/invitation-repository";

// 32バイトをbase64urlにすると43文字になる。
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

async function sha256(token: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export const invitationTokens: InvitationTokens = {
  issue: async () => {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const token = btoa(String.fromCharCode(...bytes))
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replace("=", "");
    return { token, tokenHash: await sha256(token) };
  },
  hash: async (token) => (TOKEN.test(token) ? sha256(token) : undefined),
};

import type { LineCodes } from "../application/line-link-repository";

// 見間違えやすいI、L、O、Uを除いた32文字。
const LETTERS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const CODE = /^LifeLog-[0-9A-HJKMNP-TV-Z]{10}$/;

async function sha256(code: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(code),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export const lineCodes: LineCodes = {
  issue: async () => {
    const bytes = crypto.getRandomValues(new Uint8Array(10));
    const code = `LifeLog-${[...bytes].map((byte) => LETTERS[byte % 32]).join("")}`;
    return { code, codeHash: await sha256(code) };
  },
  hash: async (text) => {
    const code = text.trim();
    return CODE.test(code) ? sha256(code) : undefined;
  },
};

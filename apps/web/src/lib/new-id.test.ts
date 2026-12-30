import { afterEach, expect, test, vi } from "vitest";
import { newId } from "./new-id";

const { crypto } = globalThis;

afterEach(() => vi.unstubAllGlobals());

/** httpで開いたページと同じように、randomUUIDのない状態にする。 */
const stubCrypto = (
  getRandomValues = (bytes: Uint8Array<ArrayBuffer>) =>
    crypto.getRandomValues(bytes),
) => vi.stubGlobal("crypto", { getRandomValues });

test("randomUUIDがなくても、毎回違う、バージョン4のUUIDを作る", () => {
  stubCrypto();
  const ids = Array.from({ length: 100 }, newId);

  expect(new Set(ids).size).toBe(100);
  for (const id of ids) {
    expect(id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  }
});

test.each([
  [0x00, "00000000-0000-4000-8000-000000000000"],
  [0xff, "ffffffff-ffff-4fff-bfff-ffffffffffff"],
])("乱数がどれも%iでも、桁とバージョンが正しい", (value, id) => {
  stubCrypto((bytes) => bytes.fill(value));
  expect(newId()).toBe(id);
});

import { expect, test } from "vitest";
import { contrast, rgbOf } from "./test-colors";

const sources = import.meta.glob<string>(["./**/*.tsx", "./**/*.ts"], {
  query: "?raw",
  import: "default",
  eager: true,
});
const usersOf = (className: RegExp) =>
  Object.entries(sources)
    .filter(
      ([path, source]) => !path.includes(".test.") && className.test(source),
    )
    .map(([path]) => path);

const WHITE = [255, 255, 255];
const surface = rgbOf("bg-surface", "bg");

test("一番薄い色は、線と印だけに使い、文字には使わない", () => {
  // 読むには薄すぎる。
  expect(contrast(rgbOf("text-faint", "text"), WHITE)).toBeLessThan(4.5);
  expect(usersOf(/\bstroke-faint\b/)).not.toEqual([]);
  expect(usersOf(/\btext-faint\b/)).toEqual([]);
});

test("控えめな文字も、背景との明るさの比は4.5以上で、ふつうの文字とは見分けられる", () => {
  const sub = rgbOf("text-sub", "text");
  expect(contrast(sub, WHITE)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(sub, surface)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(sub, rgbOf("text-ink", "text"))).toBeGreaterThan(2.5);
});

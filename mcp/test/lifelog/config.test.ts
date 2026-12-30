import { expect, test } from "vitest";
import { parseLifelogUrl } from "../../src/lifelog/config";

test.each([
  ["https://lifelog.example.com", "https://lifelog.example.com"],
  ["https://lifelog.example.com/calendar?a=1", "https://lifelog.example.com"],
  [" https://lifelog.example.com/ ", "https://lifelog.example.com"],
  ["http://localhost:5173", "http://localhost:5173"],
  ["http://127.0.0.1:5173", "http://127.0.0.1:5173"],
])("%s を使える", (input, origin) => {
  expect(parseLifelogUrl(input).href).toBe(`${origin}/`);
});

test.each([
  undefined,
  "",
  "lifelog",
  "http://lifelog.example.com",
  "http://localhost.example.com",
  "file:///etc/hosts",
  "https://user:pass@lifelog.example.com",
])("%s は断る", (input) => {
  expect(() => parseLifelogUrl(input)).toThrow("LifeLogのURL");
});

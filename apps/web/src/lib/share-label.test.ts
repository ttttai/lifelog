import { expect, test } from "vitest";
import { shareLabel } from "./share-label";

test("割合は、残りがあれば99%まで、金額があれば「1%未満」からにする", () => {
  expect(shareLabel(1, 3)).toBe("33%");
  expect(shareLabel(5, 5)).toBe("100%");
  expect(shareLabel(999, 1000)).toBe("99%");
  expect(shareLabel(1, 100)).toBe("1%");
  expect(shareLabel(0, 1000)).toBe("0%");
  expect(shareLabel(9, 1000)).toBe("1%未満");
});

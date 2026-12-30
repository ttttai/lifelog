import { expect, test } from "vitest";
import { axisLabel, axisTicks } from "./chart-scale";

test.each([
  [7_825_000, [0, 2_000_000, 4_000_000, 6_000_000, 8_000_000]],
  [8_000_001, [0, 4_000_000, 8_000_000, 12_000_000]],
  [300_000, [0, 100_000, 200_000, 300_000]],
  [3, [0, 1, 2, 3]],
  [0, [0, 1]],
])("%i円までの目盛り", (max, ticks) => {
  expect(axisTicks(max)).toEqual(ticks);
});

test.each([
  [0, "0"],
  [5_000, "5,000"],
  [800_000, "80万"],
  [12_000_000, "1,200万"],
  [150_000_000, "1.5億"],
])("%i円の目盛りの名前", (amount, label) => {
  expect(axisLabel(amount)).toBe(label);
});

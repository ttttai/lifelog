import { expect, test } from "vitest";
import { mergeDraft } from "../../src/records/update-record";

test("省いた項目は今のままにし、nullは消す", () => {
  type Draft = { title: string; note: string | null; place: string };
  expect(
    mergeDraft<Draft>(
      { title: "歯医者", note: "保険証", place: "駅前" },
      { title: "眼科", note: null, place: undefined },
    ),
  ).toEqual({ title: "眼科", note: null, place: "駅前" });
});

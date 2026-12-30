import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { contrast, rgbOf } from "../../test-colors";
import { SegmentedControl } from "./segmented-control";

test("選んでいない文字と背景の明るさの比は4.5以上", () => {
  render(
    <SegmentedControl
      label="表示する内容"
      options={[
        { value: "a", label: "予定" },
        { value: "b", label: "家計簿" },
      ]}
      value="a"
      onChange={() => {}}
    />,
  );

  const text = screen.getByText("家計簿").parentElement?.className ?? "";
  const background =
    screen.getByRole("group").querySelector("div")?.className ?? "";
  expect(
    contrast(rgbOf(text, "text"), rgbOf(background, "bg")),
  ).toBeGreaterThanOrEqual(4.5);
});

// iOS 27のSafariは、:checkedで付けた印を描き直さないことがある。
test("選んだ印は、ブラウザの選択の状態ではなく、渡した値で決まる", () => {
  render(
    <SegmentedControl
      label="表示する内容"
      options={[
        { value: "a", label: "予定" },
        { value: "b", label: "家計簿" },
      ]}
      value="b"
      onChange={() => {}}
    />,
  );

  const mark = (label: string) => screen.getByText(label).parentElement;
  expect(mark("家計簿")).toHaveClass("bg-white", "font-bold", "text-ink");
  expect(mark("予定")).not.toHaveClass("bg-white");
});

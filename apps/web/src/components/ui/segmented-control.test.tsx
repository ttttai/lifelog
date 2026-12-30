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

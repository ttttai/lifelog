import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { LoadError } from "./load-error";

test("理由を出し、「もう一度試す」で読み直しを頼む", async () => {
  const onRetry = vi.fn();
  render(<LoadError onRetry={onRetry} />);
  expect(screen.getByRole("alert")).toHaveTextContent(
    "サーバーにつながりません",
  );

  await userEvent.click(screen.getByRole("button", { name: "もう一度試す" }));

  expect(onRetry).toHaveBeenCalledOnce();
});

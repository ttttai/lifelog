import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { SessionProvider } from "./lib/session";

type Current = { client?: QueryClient };

function Probe({ current }: { current: Current }) {
  current.client = useQueryClient();
  return null;
}

export function renderWithSession(ui: ReactNode) {
  // セッションが作り直されると、QueryClientは入れ替わる。
  const current: Current = {};
  render(
    <SessionProvider>
      <Probe current={current} />
      {ui}
    </SessionProvider>,
  );
  return { current, user: userEvent.setup() };
}

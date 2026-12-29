import { RouterProvider } from "@tanstack/react-router";
import { useState } from "react";
import { SessionProvider } from "../lib/session";
import { AuthGate } from "./auth-gate";
import { createAppRouter } from "./router";

export function App() {
  // ルーターはURLを持つので、セッションを作り直しても使い続ける。
  const [router] = useState(createAppRouter);
  return (
    <SessionProvider>
      <AuthGate>
        <RouterProvider router={router} />
      </AuthGate>
    </SessionProvider>
  );
}

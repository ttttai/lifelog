import { RouterProvider } from "@tanstack/react-router";
import { useState } from "react";
import { LOGIN_COMPLETE_PATH } from "../features/auth/access-login";
import { SessionProvider } from "../lib/session";
import { AuthGate } from "./auth-gate";
import { LoginComplete } from "./login-complete";
import { createAppRouter } from "./router";

export function App() {
  // ルーターはURLを持つので、セッションを作り直しても使い続ける。
  const [router] = useState(createAppRouter);
  // ログインのためだけに開いたタブでは、記録を読まない。
  if (window.location.pathname === LOGIN_COMPLETE_PATH) {
    return <LoginComplete />;
  }
  return (
    <SessionProvider>
      <AuthGate>
        <RouterProvider router={router} />
      </AuthGate>
    </SessionProvider>
  );
}

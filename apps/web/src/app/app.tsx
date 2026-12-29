import { RouterProvider } from "@tanstack/react-router";
import { useState } from "react";
import { AuthGate } from "./auth-gate";
import { createAppRouter } from "./router";

export function App() {
  const [router] = useState(createAppRouter);
  return (
    <AuthGate>
      <RouterProvider router={router} />
    </AuthGate>
  );
}

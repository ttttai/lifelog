import { Hono } from "hono";
import {
  identifyUser,
  type UserRepository,
} from "./modules/auth/application/identify-user";
import { readLocalLoginEmail } from "./modules/auth/presentation/local-login-cookie";
import { localLoginRoutes } from "./modules/auth/presentation/local-login-routes";
import { meRoutes } from "./modules/auth/presentation/me-routes";
import type { DatabasePing } from "./modules/health/application/check-health";
import { healthRoutes } from "./modules/health/presentation/routes";
import {
  errorResponse,
  handleError,
} from "./shared/presentation/error-response";
import { requireUser } from "./shared/presentation/require-user";

export function createApp(deps: {
  database: DatabasePing;
  users: UserRepository;
  localLoginEnabled: boolean;
}) {
  const signedIn = requireUser((c) =>
    identifyUser(deps.users, readLocalLoginEmail(c, deps.localLoginEnabled)),
  );
  return new Hono()
    .route("/api/health", healthRoutes(deps))
    .route("/api/local-login", localLoginRoutes(deps))
    .route("/api/me", meRoutes({ requireUser: signedIn }))
    .onError(handleError)
    .notFound((c) => errorResponse(c, "not_found"));
}

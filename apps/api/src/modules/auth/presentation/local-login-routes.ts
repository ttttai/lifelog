import {
  type LocalLoginResponse,
  type LocalLoginUsersResponse,
  localLoginRequestSchema,
} from "@lifelog/contract";
import { Hono } from "hono";
import { errorResponse } from "../../../shared/presentation/error-response";
import { validateJson } from "../../../shared/presentation/validate-json";
import {
  identifyUser,
  type UserRepository,
} from "../application/identify-user";
import {
  findLocalLoginUser,
  localLoginUsers,
} from "../application/local-login";
import {
  clearLocalLoginCookie,
  isLocalLoginUsable,
  writeLocalLoginCookie,
} from "./local-login-cookie";

export function localLoginRoutes(deps: {
  users: UserRepository;
  localLoginEnabled: boolean;
}) {
  return new Hono()
    .use(async (c, next) => {
      // 使えない場所では、APIがないのと同じ応答にする。
      if (!isLocalLoginUsable(c, deps.localLoginEnabled)) {
        return errorResponse(c, "not_found");
      }
      await next();
    })
    .get("/users", (c) => {
      const body: LocalLoginUsersResponse = { users: localLoginUsers };
      return c.json(body);
    })
    .post("/", validateJson(localLoginRequestSchema), async (c) => {
      const user = await identifyUser(
        deps.users,
        findLocalLoginUser(c.req.valid("json").email)?.email,
      );
      if (!user) {
        return errorResponse(c, "validation_failed", [
          {
            path: "email",
            message: "開発用のメールアドレスを指定してください",
          },
        ]);
      }
      writeLocalLoginCookie(c, user.email);
      const body: LocalLoginResponse = { user };
      return c.json(body);
    })
    .delete("/", (c) => {
      clearLocalLoginCookie(c);
      return c.body(null, 204);
    });
}

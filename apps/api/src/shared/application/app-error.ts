import type { ApiErrorCode } from "@lifelog/contract";

export class AppError extends Error {
  override name = "AppError";

  constructor(readonly code: ApiErrorCode) {
    super(code);
  }
}

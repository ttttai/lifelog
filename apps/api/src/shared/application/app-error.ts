import type { ApiErrorCode, FieldError } from "@lifelog/contract";

export class AppError extends Error {
  override name = "AppError";

  constructor(
    readonly code: ApiErrorCode,
    readonly fields: FieldError[] = [],
  ) {
    super(code);
  }
}

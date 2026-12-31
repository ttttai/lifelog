import type { ApiErrorCode, FieldError } from "@lifelog/contract";
import type { Context, ErrorHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { AppError } from "../application/app-error";

const statusByCode: Record<ApiErrorCode, ContentfulStatusCode> = {
  validation_failed: 400,
  unauthenticated: 401,
  not_found: 404,
  already_in_group: 409,
  group_full: 409,
  version_conflict: 409,
  id_taken: 409,
  invitation_not_found: 404,
  invitation_used: 410,
  invitation_expired: 410,
  invitation_revoked: 410,
  line_failed: 502,
  internal_error: 500,
};

export function errorResponse(
  c: Context,
  code: ApiErrorCode,
  fields: FieldError[] = [],
) {
  const error = code === "validation_failed" ? { code, fields } : { code };
  return c.json({ error }, statusByCode[code]);
}

export const handleError: ErrorHandler = (error, c) => {
  if (error instanceof AppError) {
    return errorResponse(c, error.code, error.fields);
  }
  // Honoは読めない本文などを400のHTTPExceptionで知らせる。
  if (error instanceof HTTPException && error.status === 400) {
    return errorResponse(c, "validation_failed");
  }
  console.error(error);
  return errorResponse(c, "internal_error");
};

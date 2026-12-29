import type { Context } from "hono";
import { validator } from "hono/validator";
import type { z } from "zod";
import { errorResponse } from "./error-response";

export function validateJson<T>(schema: z.ZodType<T>) {
  return validator("json", (value, c) => {
    // ほかのサイトのフォームから送れないように、JSON以外は断る。
    // HonoはContent-Typeが違うと本文を読まずに{}を渡す。
    const mediaType = c.req.header("Content-Type")?.split(";")[0];
    if (mediaType?.trim().toLowerCase() !== "application/json") {
      return errorResponse(c, "validation_failed");
    }

    return parse(c, schema, value);
  });
}

export function validateQuery<T>(schema: z.ZodType<T>) {
  return validator("query", (value, c) => parse(c, schema, value));
}

function parse<T>(c: Context, schema: z.ZodType<T>, value: unknown) {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  // 本文全体の誤りは、指せる項目がないので除く。
  const fields = result.error.issues
    .filter((issue) => issue.path.length > 0)
    // 画面は項目ごとに理由を出すので、項目の中のどこが誤っていても、項目の名前で返す。
    .map(({ path, message }) => ({ path: String(path[0]), message }));
  return errorResponse(c, "validation_failed", fields);
}

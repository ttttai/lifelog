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

    const result = schema.safeParse(value);
    if (!result.success) {
      // 本文全体の誤りは、指せる項目がないので除く。
      const fields = result.error.issues
        .filter((issue) => issue.path.length > 0)
        .map(({ path, message }) => ({ path: path.join("."), message }));
      return errorResponse(c, "validation_failed", fields);
    }
    return result.data;
  });
}

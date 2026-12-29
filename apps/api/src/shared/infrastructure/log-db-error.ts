import { DrizzleQueryError } from "drizzle-orm";

// DrizzleQueryErrorは渡した値（メールアドレスや名前）を持つので、原因だけを残す。
export async function withDbErrorLog<T>(
  failed: string,
  run: () => Promise<T>,
): Promise<T> {
  try {
    return await run();
  } catch (error) {
    console.error(
      failed,
      error instanceof DrizzleQueryError ? error.cause : error,
    );
    throw new Error(failed);
  }
}

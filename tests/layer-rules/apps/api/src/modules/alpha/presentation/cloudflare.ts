// @expect lint/style/noRestrictedImports
import { env } from "cloudflare:workers";
export const a = env;

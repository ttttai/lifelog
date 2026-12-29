import { code } from "../application/valid";

export const stored = (db: D1Database) => db.prepare(code);

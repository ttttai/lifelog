import { drizzle } from "drizzle-orm/d1";
import type { Repo } from "../application/valid";

export const create = (db: D1Database): Repo => {
  drizzle(db);
  return { days: () => [] };
};

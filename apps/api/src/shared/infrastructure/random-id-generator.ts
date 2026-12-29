import type { IdGenerator } from "../application/id-generator";

export const randomIdGenerator: IdGenerator = {
  next: () => crypto.randomUUID(),
};

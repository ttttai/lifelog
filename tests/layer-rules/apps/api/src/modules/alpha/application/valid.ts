import { monthGrid } from "@lifelog/domain";

export interface Repo {
  days(): string[];
}
export const repo: Repo = { days: () => monthGrid("2027-01") };

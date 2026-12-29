import type { Group } from "@lifelog/contract";

// Tailwindが拾えるように、クラス名は組み立てずに書く。
export const memberTextClasses: Record<
  Group["members"][number]["color"],
  string
> = {
  blue: "text-member-blue",
  rose: "text-member-rose",
};

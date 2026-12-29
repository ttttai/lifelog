import type { Tone } from "./event-items";

// Tailwindが拾えるように、クラス名は組み立てずに書く。
export const barClasses: Record<Tone, string> = {
  first: "bg-member-blue",
  second: "bg-member-rose",
  everyone: "bg-everyone",
};

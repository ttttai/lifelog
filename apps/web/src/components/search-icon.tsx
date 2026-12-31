import { Search } from "lucide-react";
import { cn } from "../lib/cn";

export function SearchIcon({ className }: { className?: string }) {
  return <Search className={cn("size-[20px] shrink-0", className)} />;
}

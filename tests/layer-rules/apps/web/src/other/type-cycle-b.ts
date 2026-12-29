// @expect lint/suspicious/noImportCycles
import type { A } from "./type-cycle-a";
export type B = A | 2;

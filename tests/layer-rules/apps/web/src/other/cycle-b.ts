// @expect lint/suspicious/noImportCycles
import { a } from "./cycle-a";
export const b = () => a;

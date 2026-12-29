// @expect lint/suspicious/noImportCycles
export * from "./dynamic-cycle-b";
export const c = 1;

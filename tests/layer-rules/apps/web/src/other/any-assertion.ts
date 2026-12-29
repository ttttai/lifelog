// @expect lint/suspicious/noExplicitAny
export const a = (x: unknown) => x as any;

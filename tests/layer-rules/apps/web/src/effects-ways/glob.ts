// @expect layer-rules/static-specifier
export const all = import.meta.glob("../features/*/*.ts");

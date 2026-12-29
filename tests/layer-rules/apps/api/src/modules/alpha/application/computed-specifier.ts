// @expect layer-rules/static-specifier
export const load = (name: string) => import(name);

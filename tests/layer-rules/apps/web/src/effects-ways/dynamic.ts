// @expect layer-rules/react-named-imports
export const load = async () => (await import("react")).useEffect;

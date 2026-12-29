export const load = async () => {
// @expect lint/style/noRestrictedImports layer-rules/react-named-imports
  const { useEffect } = await import("react");
  return useEffect;
};

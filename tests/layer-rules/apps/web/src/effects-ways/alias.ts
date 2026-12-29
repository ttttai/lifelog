// @expect lint/style/noRestrictedImports
import { useEffect as useMount } from "react";
export const a = useMount;

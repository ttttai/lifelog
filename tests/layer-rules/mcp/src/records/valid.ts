import type { Group } from "@lifelog/contract";
import { api } from "../lifelog/api";

export const record = (group: Group) => [group, api];

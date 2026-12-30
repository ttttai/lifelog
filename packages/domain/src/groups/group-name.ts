import { type ParsedName, parseName } from "../text/parse-text";

export const GROUP_NAME_MAX_LENGTH = 30;

export const parseGroupName = (input: string): ParsedName =>
  parseName(input, GROUP_NAME_MAX_LENGTH);

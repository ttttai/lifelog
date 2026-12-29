import { type ParsedName, parseName } from "./parse-name";

export const GROUP_NAME_MAX_LENGTH = 30;

export const parseGroupName = (input: string): ParsedName =>
  parseName(input, GROUP_NAME_MAX_LENGTH);

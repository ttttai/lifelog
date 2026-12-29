import { type ParsedName, parseName } from "../text/parse-text";

export const DISPLAY_NAME_MAX_LENGTH = 20;

export const parseDisplayName = (input: string): ParsedName =>
  parseName(input, DISPLAY_NAME_MAX_LENGTH);

import { type ParsedName, parseName } from "./parse-name";

export const DISPLAY_NAME_MAX_LENGTH = 20;

export const parseDisplayName = (input: string): ParsedName =>
  parseName(input, DISPLAY_NAME_MAX_LENGTH);

/** 文字コードの順に比べる。APIの並び順と同じ。 */
export const compareText = (a: string, b: string) =>
  a < b ? -1 : a > b ? 1 : 0;

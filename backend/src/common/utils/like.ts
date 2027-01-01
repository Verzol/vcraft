/** `LIKE` pattern for "contains `text`"; use with `ESCAPE '!'` so `%` and `_` match themselves. */
export function containsPattern(text: string): string {
  return `%${text.replace(/[!%_]/g, (c) => `!${c}`)}%`;
}

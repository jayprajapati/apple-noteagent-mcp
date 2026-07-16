// ASCII record/field separators for structured AppleScript output.
// Using control characters avoids escaping issues with note titles
// containing commas, newlines, quotes, or other special characters.

/** Unit Separator - separates fields within a record */
export const FIELD_SEP = "\x1f";

/** Record Separator - separates records */
export const RECORD_SEP = "\x1e";

/**
 * Parse structured output from AppleScript using record/field separators.
 */
export function parseStructuredOutput<T>(
  output: string,
  parser: (fields: string[]) => T
): T[] {
  if (!output || !output.trim()) return [];

  const records = output.split(RECORD_SEP).filter((r) => r.length > 0);
  return records.map((record) => {
    const fields = record.split(FIELD_SEP);
    return parser(fields);
  });
}

/**
 * Parse a date string from AppleScript into a Date object.
 */
export function parseAppleScriptDate(dateStr: string): Date {
  if (!dateStr || dateStr === "missing value") {
    return new Date(0);
  }
  const date = new Date(dateStr);
  return isNaN(date.getTime()) ? new Date(0) : date;
}

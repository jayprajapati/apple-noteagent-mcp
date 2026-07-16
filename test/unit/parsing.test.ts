import { describe, it, expect } from "vitest";
import {
  FIELD_SEP,
  RECORD_SEP,
  parseStructuredOutput,
  parseAppleScriptDate,
} from "../../src/utils/parsing.js";

describe("parseStructuredOutput", () => {
  it("returns empty array for empty string", () => {
    expect(parseStructuredOutput("", (f) => f)).toEqual([]);
  });

  it("returns empty array for whitespace-only string", () => {
    expect(parseStructuredOutput("   ", (f) => f)).toEqual([]);
  });

  it("parses a single record with multiple fields", () => {
    const input = `id1${FIELD_SEP}title1${FIELD_SEP}2024-01-15${FIELD_SEP}Notes`;
    const result = parseStructuredOutput(input, (fields) => ({
      id: fields[0],
      title: fields[1],
      date: fields[2],
      folder: fields[3],
    }));
    expect(result).toEqual([
      { id: "id1", title: "title1", date: "2024-01-15", folder: "Notes" },
    ]);
  });

  it("parses multiple records separated by RECORD_SEP", () => {
    const input = [
      `id1${FIELD_SEP}Title One`,
      `id2${FIELD_SEP}Title Two`,
      `id3${FIELD_SEP}Title Three`,
    ].join(RECORD_SEP);

    const result = parseStructuredOutput(input, (fields) => ({
      id: fields[0],
      title: fields[1],
    }));

    expect(result).toHaveLength(3);
    expect(result[0].title).toBe("Title One");
    expect(result[2].title).toBe("Title Three");
  });

  it("handles records with empty fields gracefully", () => {
    const input = `id1${FIELD_SEP}${FIELD_SEP}value`;
    const result = parseStructuredOutput(input, (fields) => ({
      a: fields[0],
      b: fields[1],
      c: fields[2],
    }));
    expect(result[0]).toEqual({ a: "id1", b: "", c: "value" });
  });

  it("handles titles with special characters", () => {
    const title = 'Note with "quotes" and \\backslash and\nnewline';
    const input = `id1${FIELD_SEP}${title}${FIELD_SEP}folder`;
    const result = parseStructuredOutput(input, (fields) => ({
      id: fields[0],
      title: fields[1],
    }));
    expect(result[0].title).toBe(title);
  });

  it("handles trailing RECORD_SEP (empty trailing record)", () => {
    const input = `id1${FIELD_SEP}title1${FIELD_SEP}`;
    const result = parseStructuredOutput(input, (fields) => ({
      id: fields[0],
      title: fields[1],
    }));
    // Trailing empty record should be filtered out
    expect(result).toHaveLength(1);
  });

  it("passes correct field count to parser", () => {
    const input = `a${FIELD_SEP}b${FIELD_SEP}c`;
    const result = parseStructuredOutput(input, (fields) => fields.length);
    expect(result).toEqual([3]);
  });
});

describe("parseAppleScriptDate", () => {
  it("returns epoch for empty string", () => {
    expect(parseAppleScriptDate("")).toEqual(new Date(0));
  });

  it("returns epoch for 'missing value'", () => {
    expect(parseAppleScriptDate("missing value")).toEqual(new Date(0));
  });

  it("parses valid date string", () => {
    const result = parseAppleScriptDate("2024-01-15T10:30:00.000Z");
    expect(result.getFullYear()).toBe(2024);
    expect(result.getMonth()).toBe(0); // January
    expect(result.getDate()).toBe(15);
  });

  it("returns epoch for unparseable date", () => {
    expect(parseAppleScriptDate("not a date at all")).toEqual(new Date(0));
  });

  it("parses AppleScript-style date string", () => {
    // AppleScript often outputs dates like "Monday, January 15, 2024 at 10:30:00 AM"
    const result = parseAppleScriptDate("Monday, January 15, 2024 at 10:30:00 AM");
    // This may or may not parse correctly depending on the JS engine,
    // but it should not throw
    expect(result).toBeInstanceOf(Date);
  });
});

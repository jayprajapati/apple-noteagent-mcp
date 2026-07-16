import { describe, it, expect } from "vitest";
import {
  escapeForAppleScript,
  escapeHtmlForAppleScript,
  isValidNoteId,
  isValidFolderName,
  textResponse,
  errorResponse,
  withErrorHandling,
  DEV_TEMPLATES,
} from "../../src/utils/helpers.js";

// ─── escapeForAppleScript ────────────────────────────────────────
describe("escapeForAppleScript", () => {
  it("escapes backslashes", () => {
    expect(escapeForAppleScript("path\\to\\file")).toBe("path\\\\to\\\\file");
  });

  it("escapes double quotes", () => {
    expect(escapeForAppleScript('say "hello"')).toBe('say \\"hello\\"');
  });

  it("escapes newlines", () => {
    expect(escapeForAppleScript("line1\nline2")).toBe("line1\\nline2");
  });

  it("escapes carriage returns", () => {
    expect(escapeForAppleScript("line1\rline2")).toBe("line1\\rline2");
  });

  it("escapes tabs", () => {
    expect(escapeForAppleScript("col1\tcol2")).toBe("col1\\tcol2");
  });

  it("escapes multiple special characters", () => {
    const input = 'She said: "hello\\world"\n\t!';
    const result = escapeForAppleScript(input);
    expect(result).toBe('She said: \\"hello\\\\world\\"\\n\\t!');
  });

  it("handles empty string", () => {
    expect(escapeForAppleScript("")).toBe("");
  });
});

// ─── escapeHtmlForAppleScript ────────────────────────────────────
describe("escapeHtmlForAppleScript", () => {
  it("escapes backslashes in HTML", () => {
    expect(escapeHtmlForAppleScript("path\\to")).toBe("path\\\\to");
  });

  it("escapes double quotes in HTML", () => {
    expect(escapeHtmlForAppleScript('click "here"')).toBe('click \\"here\\"');
  });

  it("does NOT escape HTML tags", () => {
    expect(escapeHtmlForAppleScript("<b>bold</b>")).toBe("<b>bold</b>");
  });

  it("does NOT escape newlines", () => {
    expect(escapeHtmlForAppleScript("a\nb")).toBe("a\nb");
  });
});

// ─── isValidNoteId ───────────────────────────────────────────────
describe("isValidNoteId", () => {
  it("accepts valid x-coredata URL", () => {
    expect(isValidNoteId("x-coredata://abc123/Notes/p1")).toBe(true);
  });

  it("rejects plain string", () => {
    expect(isValidNoteId("my-note")).toBe(false);
  });

  it("rejects empty string", () => {
    expect(isValidNoteId("")).toBe(false);
  });

  it("rejects UUID without prefix", () => {
    expect(isValidNoteId("550e8400-e29b-41d4-a716-446655440000")).toBe(false);
  });
});

// ─── isValidFolderName ──────────────────────────────────────────
describe("isValidFolderName", () => {
  it("accepts valid name", () => {
    expect(isValidFolderName("My Notes")).toBe(true);
  });

  it("rejects empty string", () => {
    expect(isValidFolderName("")).toBe(false);
  });

  it("rejects colon character", () => {
    expect(isValidFolderName("Notes:Work")).toBe(false);
  });

  it("rejects name > 255 chars", () => {
    expect(isValidFolderName("x".repeat(256))).toBe(false);
  });

  it("accepts 255 char name", () => {
    expect(isValidFolderName("x".repeat(255))).toBe(true);
  });
});

// ─── textResponse ────────────────────────────────────────────────
describe("textResponse", () => {
  it("returns text content", () => {
    const res = textResponse("hello world");
    expect(res.content).toEqual([{ type: "text", text: "hello world" }]);
    expect(res.isError).toBeUndefined();
  });
});

// ─── errorResponse ──────────────────────────────────────────────
describe("errorResponse", () => {
  it("returns error with isError flag", () => {
    const res = errorResponse("something broke");
    expect(res.content[0].text).toBe("Error: something broke");
    expect(res.isError).toBe(true);
  });
});

// ─── withErrorHandling ──────────────────────────────────────────
describe("withErrorHandling", () => {
  it("returns handler result on success", async () => {
    const result = await withErrorHandling(async () => 42, "test");
    expect(result).toBe(42);
  });

  it("returns error response on failure", async () => {
    const result = await withErrorHandling(
      async () => {
        throw new Error("boom");
      },
      "test context"
    );
    expect(result).toHaveProperty("isError", true);
    expect((result as any).content[0].text).toContain("boom");
    expect((result as any).content[0].text).toContain("test context");
  });

  it("handles non-Error thrown values", async () => {
    const result = await withErrorHandling(
      async () => {
        throw "string error";
      },
      "ctx"
    );
    expect((result as any).content[0].text).toContain("string error");
  });
});

// ─── DEV_TEMPLATES ──────────────────────────────────────────────
describe("DEV_TEMPLATES", () => {
  it("standup template contains sections", () => {
    const html = DEV_TEMPLATES.standup("Shipped auth");
    expect(html).toContain("What I did yesterday");
    expect(html).toContain("Shipped auth");
    expect(html).toContain("What I'll do today");
    expect(html).toContain("Blockers");
  });

  it("standup template uses placeholder when no content", () => {
    const html = DEV_TEMPLATES.standup();
    expect(html).toContain("—");
  });

  it("debug template contains sections", () => {
    const html = DEV_TEMPLATES.debug("Null pointer in login");
    expect(html).toContain("Issue");
    expect(html).toContain("Null pointer in login");
    expect(html).toContain("Steps to Reproduce");
    expect(html).toContain("Root Cause");
    expect(html).toContain("Fix");
  });

  it("commit template contains sections", () => {
    const html = DEV_TEMPLATES.commit("fix: resolve race condition");
    expect(html).toContain("Message");
    expect(html).toContain("fix: resolve race condition");
    expect(html).toContain("Files Changed");
    expect(html).toContain("Notes");
  });

  it("snippet template includes language and code", () => {
    const html = DEV_TEMPLATES.snippet(
      'const x = 1;',
      "typescript",
      "src/index.ts"
    );
    expect(html).toContain("Code Snippet");
    expect(html).toContain("typescript");
    expect(html).toContain("src/index.ts");
    expect(html).toContain("const x = 1;");
  });

  it("snippet template works without context", () => {
    const html = DEV_TEMPLATES.snippet("print('hi')", "python");
    expect(html).toContain("python");
    expect(html).not.toContain("Context:");
  });

  it("snippet escapes quotes in code for AppleScript safety", () => {
    const html = DEV_TEMPLATES.snippet(
      'const x = "hello"',
      "javascript"
    );
    // escapeHtmlForAppleScript escapes \ and " but not < >
    expect(html).toContain('\\"hello\\"');
  });
});

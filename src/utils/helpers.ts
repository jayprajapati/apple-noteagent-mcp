// ─── AppleScript String Escaping ───────────────────────────────────

/**
 * Escape a string for use inside AppleScript double quotes.
 * Handles backslashes, double quotes, and newlines.
 */
export function escapeForAppleScript(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    .replace(/\t/g, "\\t");
}

/**
 * Escape HTML content for AppleScript (minimal escaping).
 * Only escapes backslashes and double quotes since content is already HTML.
 */
export function escapeHtmlForAppleScript(html: string): string {
  return html.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

// ─── Validation ────────────────────────────────────────────────────

/**
 * Validate that a note ID matches the expected CoreData URL format.
 */
export function isValidNoteId(id: string): boolean {
  return /^x-coredata:\/\/.+$/.test(id);
}

/**
 * Validate folder name (no special characters that break AppleScript).
 */
export function isValidFolderName(name: string): boolean {
  if (!name || name.length === 0) return false;
  if (name.length > 255) return false;
  if (name.includes(":")) return false;
  return true;
}

// ─── Response Formatting ───────────────────────────────────────────

export interface McpResponse {
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
}

export function textResponse(text: string): McpResponse {
  return {
    content: [{ type: "text", text }],
  };
}

export function errorResponse(message: string): McpResponse {
  return {
    content: [{ type: "text", text: `Error: ${message}` }],
    isError: true,
  };
}

/**
 * Wrap an async handler with try/catch, returning errorResponse on failure.
 */
export async function withErrorHandling<T>(
  handler: () => Promise<T>,
  context: string
): Promise<T | McpResponse> {
  try {
    return await handler();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return errorResponse(`${context}: ${message}`);
  }
}

// ─── Developer Templates ───────────────────────────────────────────

export const DEV_TEMPLATES = {
  standup: (content?: string) =>
    `<h2>Daily Standup - ${new Date().toLocaleDateString()}</h2>
<h3>What I did yesterday</h3>
<p>${content ?? "—"}</p>
<h3>What I'll do today</h3>
<p>—</p>
<h3>Blockers</h3>
<p>None</p>`,

  debug: (content?: string) =>
    `<h2>Debug Session - ${new Date().toLocaleDateString()}</h2>
<h3>Issue</h3>
<p>${content ?? "—"}</p>
<h3>Steps to Reproduce</h3>
<ol><li>—</li></ol>
<h3>Root Cause</h3>
<p>—</p>
<h3>Fix</h3>
<p>—</p>`,

  commit: (content?: string) =>
    `<h2>Commit Log - ${new Date().toLocaleDateString()}</h2>
<h3>Message</h3>
<p>${content ?? "—"}</p>
<h3>Files Changed</h3>
<p>—</p>
<h3>Notes</h3>
<p>—</p>`,

  snippet: (code: string, language: string, context?: string) =>
    `<h2>Code Snippet</h2>
<p><strong>Language:</strong> ${language}</p>
${context ? `<p><strong>Context:</strong> ${context}</p>` : ""}
<pre><code>${escapeHtmlForAppleScript(code)}</code></pre>`,
} as const;

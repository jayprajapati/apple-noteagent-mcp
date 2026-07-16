import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { NotesManager } from "../services/notes-manager.js";
import { DEV_TEMPLATES } from "../utils/helpers.js";

export function registerDeveloperTools(server: McpServer, manager: NotesManager): void {
  // 13. create_dev_note
  server.tool(
    "create_dev_note",
    "Create a developer-formatted note from a template (standup, debug, commit)",
    {
      template: z.enum(["standup", "debug", "commit"]).describe("Note template"),
      title: z.string().optional().describe("Custom title (defaults to template name + date)"),
      content: z.string().optional().describe("Initial content for the primary section"),
      folder: z.string().optional().describe("Target folder"),
      account: z.string().optional().describe("Account"),
    },
    async ({ template, title, content, folder, account }) => {
      const today = new Date().toLocaleDateString();
      const templateFn = DEV_TEMPLATES[template];
      const body = templateFn(content);
      const noteTitle = title ?? `${template.charAt(0).toUpperCase() + template.slice(1)} - ${today}`;

      const note = await manager.createNote({
        title: noteTitle,
        content: body,
        folder,
        account,
      });
      return {
        content: [{ type: "text" as const, text: JSON.stringify(note, null, 2) }],
      };
    }
  );

  // 14. create_snippet_note
  server.tool(
    "create_snippet_note",
    "Save a code snippet as a note with language tag and context",
    {
      code: z.string().describe("Code snippet to save"),
      language: z.string().describe("Programming language (e.g., typescript, python, rust)"),
      title: z.string().optional().describe("Custom title"),
      context: z.string().optional().describe("Where this snippet came from (file path, error message, etc.)"),
      folder: z.string().optional().describe("Target folder"),
      account: z.string().optional().describe("Account"),
    },
    async ({ code, language, title, context, folder, account }) => {
      const body = DEV_TEMPLATES.snippet(code, language, context);
      const noteTitle = title ?? `Snippet: ${language} - ${new Date().toLocaleDateString()}`;

      const note = await manager.createNote({
        title: noteTitle,
        content: body,
        folder,
        account,
      });
      return {
        content: [{ type: "text" as const, text: JSON.stringify(note, null, 2) }],
      };
    }
  );

  // 15. doctor
  server.tool(
    "doctor",
    "Check Notes.app health: installation, permissions, and access",
    {},
    async () => {
      const result = await manager.doctor();
      const summary = result.checks
        .map((c) => `${c.passed ? "✓" : "✗"} ${c.name}: ${c.message}`)
        .join("\n");
      const header = result.healthy ? "All checks passed" : "Some checks failed";
      return {
        content: [{ type: "text" as const, text: `${header}\n\n${summary}` }],
        isError: !result.healthy,
      };
    }
  );
}

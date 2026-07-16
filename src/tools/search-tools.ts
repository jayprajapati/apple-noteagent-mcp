import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { NotesManager } from "../services/notes-manager.js";

export function registerSearchTools(server: McpServer, manager: NotesManager): void {
  // 10. search_notes
  server.tool(
    "search_notes",
    "Search notes by keyword in title",
    {
      query: z.string().describe("Search query (matches against note titles)"),
      folder: z.string().optional().describe("Restrict search to this folder"),
      account: z.string().optional().describe("Restrict search to this account"),
    },
    async ({ query, folder, account }) => {
      const notes = await manager.searchNotes({ query, folder, account });
      if (notes.length === 0) {
        return {
          content: [{ type: "text" as const, text: `No notes found matching "${query}"` }],
        };
      }
      return {
        content: [{ type: "text" as const, text: JSON.stringify(notes, null, 2) }],
      };
    }
  );

  // 11. list_accounts
  server.tool(
    "list_accounts",
    "List available Apple Notes accounts (iCloud, On My Mac, etc.)",
    {},
    async () => {
      const accounts = await manager.listAccounts();
      if (accounts.length === 0) {
        return {
          content: [{ type: "text" as const, text: "No accounts found" }],
        };
      }
      return {
        content: [{ type: "text" as const, text: JSON.stringify(accounts, null, 2) }],
      };
    }
  );

  // 12. get_recent_notes
  server.tool(
    "get_recent_notes",
    "Get notes modified in the last N hours",
    {
      hours: z.number().default(24).describe("Number of hours to look back (default: 24)"),
      account: z.string().optional().describe("Account name"),
    },
    async ({ hours, account }) => {
      const notes = await manager.getRecentNotes({ hours, account });
      if (notes.length === 0) {
        return {
          content: [{ type: "text" as const, text: `No notes modified in the last ${hours} hours` }],
        };
      }
      return {
        content: [{ type: "text" as const, text: JSON.stringify(notes, null, 2) }],
      };
    }
  );
}

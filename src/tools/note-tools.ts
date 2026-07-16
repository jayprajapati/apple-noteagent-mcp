import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { NotesManager } from "../services/notes-manager.js";

export function registerNoteTools(server: McpServer, manager: NotesManager): void {
  // 1. create_note
  server.tool(
    "create_note",
    "Create a new note in Apple Notes",
    {
      title: z.string().describe("Note title"),
      content: z.string().describe("Note content (HTML or plain text)"),
      folder: z.string().optional().describe("Target folder name (created if missing)"),
      account: z.string().optional().describe("Target account name"),
    },
    async ({ title, content, folder, account }) => {
      const note = await manager.createNote({ title, content, folder, account });
      return {
        content: [{ type: "text" as const, text: JSON.stringify(note, null, 2) }],
      };
    }
  );

  // 2. get_note
  server.tool(
    "get_note",
    "Get a note's content by title or ID",
    {
      id: z.string().optional().describe("Note ID (x-coredata://...)"),
      title: z.string().optional().describe("Note title (exact match)"),
      account: z.string().optional().describe("Account to search in"),
    },
    async ({ id, title, account }) => {
      if (!id && !title) {
        return {
          content: [{ type: "text" as const, text: "Error: Either 'id' or 'title' is required" }],
          isError: true,
        };
      }
      const note = await manager.getNote({ id, title, account });
      if (!note) {
        return {
          content: [{ type: "text" as const, text: `Note not found: ${title ?? id}` }],
          isError: true,
        };
      }
      return {
        content: [{ type: "text" as const, text: JSON.stringify(note, null, 2) }],
      };
    }
  );

  // 3. update_note
  server.tool(
    "update_note",
    "Update a note's content (replace, append, or prepend)",
    {
      id: z.string().optional().describe("Note ID"),
      title: z.string().optional().describe("Note title"),
      content: z.string().describe("New content"),
      mode: z.enum(["replace", "append", "prepend"]).default("replace").describe("Update mode"),
      account: z.string().optional().describe("Account"),
    },
    async ({ id, title, content, mode, account }) => {
      if (!id && !title) {
        return {
          content: [{ type: "text" as const, text: "Error: Either 'id' or 'title' is required" }],
          isError: true,
        };
      }
      const note = await manager.updateNote({ id, title, content, mode, account });
      return {
        content: [{ type: "text" as const, text: JSON.stringify(note, null, 2) }],
      };
    }
  );

  // 4. delete_note
  server.tool(
    "delete_note",
    "Delete a note by title or ID",
    {
      id: z.string().optional().describe("Note ID"),
      title: z.string().optional().describe("Note title"),
      account: z.string().optional().describe("Account"),
    },
    async ({ id, title, account }) => {
      if (!id && !title) {
        return {
          content: [{ type: "text" as const, text: "Error: Either 'id' or 'title' is required" }],
          isError: true,
        };
      }
      const deleted = await manager.deleteNote({ id, title, account });
      return {
        content: [{ type: "text" as const, text: deleted ? "Note deleted" : "Failed to delete note" }],
      };
    }
  );

  // 5. list_notes
  server.tool(
    "list_notes",
    "List notes in a folder or account",
    {
      folder: z.string().optional().describe("Folder name (omit for all notes)"),
      account: z.string().optional().describe("Account name"),
    },
    async ({ folder, account }) => {
      const notes = await manager.listNotes({ folder, account });
      if (notes.length === 0) {
        return {
          content: [{ type: "text" as const, text: "No notes found" }],
        };
      }
      return {
        content: [{ type: "text" as const, text: JSON.stringify(notes, null, 2) }],
      };
    }
  );

  // 6. move_note
  server.tool(
    "move_note",
    "Move a note to a different folder",
    {
      id: z.string().optional().describe("Note ID"),
      title: z.string().optional().describe("Note title"),
      folder: z.string().describe("Target folder name"),
      account: z.string().optional().describe("Account"),
    },
    async ({ id, title, folder, account }) => {
      if (!id && !title) {
        return {
          content: [{ type: "text" as const, text: "Error: Either 'id' or 'title' is required" }],
          isError: true,
        };
      }
      const moved = await manager.moveNote({ id, title, folder, account });
      return {
        content: [{ type: "text" as const, text: moved ? `Note moved to "${folder}"` : "Failed to move note" }],
      };
    }
  );
}

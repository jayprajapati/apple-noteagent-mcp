import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { NotesManager } from "../services/notes-manager.js";

export function registerFolderTools(server: McpServer, manager: NotesManager): void {
  // 7. create_folder
  server.tool(
    "create_folder",
    "Create a new folder in Apple Notes",
    {
      name: z.string().describe("Folder name"),
      account: z.string().optional().describe("Account name"),
    },
    async ({ name, account }) => {
      const folder = await manager.createFolder({ name, account });
      return {
        content: [{ type: "text" as const, text: `Folder "${folder.name}" created` }],
      };
    }
  );

  // 8. delete_folder
  server.tool(
    "delete_folder",
    "Delete a folder and all its notes from Apple Notes",
    {
      name: z.string().describe("Folder name to delete"),
      account: z.string().optional().describe("Account name"),
    },
    async ({ name, account }) => {
      const deleted = await manager.deleteFolder({ name, account });
      return {
        content: [{ type: "text" as const, text: deleted ? `Folder "${name}" deleted` : `Failed to delete folder "${name}"` }],
      };
    }
  );

  // 9. list_folders
  server.tool(
    "list_folders",
    "List all folders in Apple Notes",
    {
      account: z.string().optional().describe("Account name (omit for all accounts)"),
    },
    async ({ account }) => {
      const folders = await manager.listFolders({ account });
      if (folders.length === 0) {
        return {
          content: [{ type: "text" as const, text: "No folders found" }],
        };
      }
      return {
        content: [{ type: "text" as const, text: JSON.stringify(folders, null, 2) }],
      };
    }
  );
}

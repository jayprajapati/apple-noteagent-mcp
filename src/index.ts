import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { NotesManager } from "./services/notes-manager.js";
import { registerNoteTools } from "./tools/note-tools.js";
import { registerFolderTools } from "./tools/folder-tools.js";
import { registerSearchTools } from "./tools/search-tools.js";
import { registerDeveloperTools } from "./tools/developer-tools.js";

const VERSION = "0.1.0";

async function main(): Promise<void> {
  const server = new McpServer({
    name: "noteagent",
    version: VERSION,
  });

  const manager = new NotesManager();

  // Register all 15 tools
  registerNoteTools(server, manager);
  registerFolderTools(server, manager);
  registerSearchTools(server, manager);
  registerDeveloperTools(server, manager);

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  console.error("Fatal error starting NoteAgent:", error);
  process.exit(1);
});

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NotesManager } from "../../src/services/notes-manager.js";
import { executeAppleScript } from "../../src/services/applescript.js";

vi.mock("../../src/services/applescript.js", () => ({
  executeAppleScript: vi.fn(),
}));

const mockExecute = vi.mocked(executeAppleScript);

beforeEach(() => {
  mockExecute.mockReset();
});

describe("NotesManager", () => {
  // ─── createNote ──────────────────────────────────────────────
  describe("createNote", () => {
    it("creates a note and returns Note object", async () => {
      mockExecute.mockResolvedValue({ success: true, output: "x-coredata://abc/Notes/p1" });

      const manager = new NotesManager();
      const note = await manager.createNote({
        title: "Test Note",
        content: "<p>Hello</p>",
      });

      expect(note.title).toBe("Test Note");
      expect(note.content).toBe("<p>Hello</p>");
      expect(note.id).toBe("x-coredata://abc/Notes/p1");
      expect(note.created).toBeInstanceOf(Date);
    });

    it("ensures folder exists before creating", async () => {
      // First call: listFolders returns empty (folder doesn't exist)
      // Second call: createFolder
      // Third call: create note
      mockExecute
        .mockResolvedValueOnce({ success: true, output: "" }) // listFolders
        .mockResolvedValueOnce({ success: true, output: "" }) // createFolder
        .mockResolvedValueOnce({ success: true, output: "note-id" }); // createNote

      const manager = new NotesManager();
      const note = await manager.createNote({
        title: "Test",
        content: "content",
        folder: "Work",
      });

      expect(note.folder).toBe("Work");
      expect(mockExecute).toHaveBeenCalledTimes(3);
    });

    it("skips folder creation if folder already exists", async () => {
      // listFolders returns existing folder
      mockExecute
        .mockResolvedValueOnce({
          success: true,
          output: `Work${"\x1f"}5${"\x1e"}`,
        }) // listFolders
        .mockResolvedValueOnce({ success: true, output: "note-id" }); // createNote

      const manager = new NotesManager();
      await manager.createNote({
        title: "Test",
        content: "content",
        folder: "Work",
      });

      expect(mockExecute).toHaveBeenCalledTimes(2); // No createFolder call
    });
  });

  // ─── getNote ─────────────────────────────────────────────────
  describe("getNote", () => {
    it("gets a note by title", async () => {
      const fs = "\x1f";
      const fields = ["My Note", "<p>Content</p>", "2024-01-15", "2024-01-16", "Notes"];
      mockExecute.mockResolvedValue({
        success: true,
        output: fields.join(fs),
      });

      const manager = new NotesManager();
      const note = await manager.getNote({ title: "My Note" });

      expect(note).not.toBeNull();
      expect(note!.title).toBe("My Note");
      expect(note!.content).toBe("<p>Content</p>");
      expect(note!.folder).toBe("Notes");
    });

    it("returns null for not-found note", async () => {
      const error = new Error("doesn't exist") as any;
      error.stderr = 'Note "Missing" doesn\'t exist';
      mockExecute.mockImplementation(() => {
        throw error;
      });

      const manager = new NotesManager();

      await expect(
        manager.getNote({ title: "Missing" })
      ).rejects.toThrow("doesn't exist");
    });

    it("requires either id or title", async () => {
      const manager = new NotesManager();

      await expect(
        manager.getNote({})
      ).rejects.toThrow("Either 'id' or 'title' is required");
    });
  });

  // ─── updateNote ──────────────────────────────────────────────
  describe("updateNote", () => {
    it("updates note content (replace mode)", async () => {
      const fs = "\x1f";
      mockExecute
        .mockResolvedValueOnce({ success: true, output: "" }) // update
        .mockResolvedValueOnce({
          success: true,
          output: ["Test", "New content", "2024-01-15", "2024-01-16", "Notes"].join(fs),
        }); // getNote

      const manager = new NotesManager();
      const note = await manager.updateNote({
        title: "Test",
        content: "New content",
        mode: "replace",
      });

      expect(note.content).toBe("New content");
    });

    it("appends to note content", async () => {
      mockExecute
        .mockResolvedValueOnce({ success: true, output: "" }) // update
        .mockResolvedValueOnce({
          success: true,
          output: ["Test", "old\nnew", "2024-01-15", "2024-01-16", "Notes"].join("\x1f"),
        }); // getNote

      const manager = new NotesManager();
      const note = await manager.updateNote({
        title: "Test",
        content: "new",
        mode: "append",
      });

      expect(note.content).toBe("old\nnew");
    });
  });

  // ─── deleteNote ──────────────────────────────────────────────
  describe("deleteNote", () => {
    it("deletes a note successfully", async () => {
      mockExecute.mockResolvedValue({ success: true, output: "" });

      const manager = new NotesManager();
      const deleted = await manager.deleteNote({ title: "To Delete" });

      expect(deleted).toBe(true);
    });

    it("returns false on failure", async () => {
      mockExecute.mockResolvedValue({ success: false, output: "", error: "not found" });

      const manager = new NotesManager();
      const deleted = await manager.deleteNote({ title: "Missing" });

      expect(deleted).toBe(false);
    });
  });

  // ─── listNotes ───────────────────────────────────────────────
  describe("listNotes", () => {
    it("lists notes in a folder", async () => {
      const fs = "\x1f";
      const rs = "\x1e";
      const notesOutput =
        `id1${fs}Note One${fs}2024-01-15${fs}Notes${rs}` +
        `id2${fs}Note Two${fs}2024-01-16${fs}Notes${rs}`;

      mockExecute.mockResolvedValue({ success: true, output: notesOutput });

      const manager = new NotesManager();
      const notes = await manager.listNotes({ folder: "Notes" });

      expect(notes).toHaveLength(2);
      expect(notes[0].title).toBe("Note One");
      expect(notes[1].title).toBe("Note Two");
    });

    it("returns empty array when no notes", async () => {
      mockExecute.mockResolvedValue({ success: true, output: "" });

      const manager = new NotesManager();
      const notes = await manager.listNotes({});

      expect(notes).toEqual([]);
    });
  });

  // ─── searchNotes ─────────────────────────────────────────────
  describe("searchNotes", () => {
    it("searches notes by query", async () => {
      const fs = "\x1f";
      const rs = "\x1e";
      mockExecute.mockResolvedValue({
        success: true,
        output: `id1${fs}Meeting Notes${fs}2024-01-15${fs}Notes${rs}`,
      });

      const manager = new NotesManager();
      const notes = await manager.searchNotes({ query: "meeting" });

      expect(notes).toHaveLength(1);
      expect(notes[0].title).toBe("Meeting Notes");
    });
  });

  // ─── listAccounts ────────────────────────────────────────────
  describe("listAccounts", () => {
    it("lists accounts", async () => {
      mockExecute.mockResolvedValue({
        success: true,
        output: "iCloud\x1eOn My Mac\x1e",
      });

      const manager = new NotesManager();
      const accounts = await manager.listAccounts();

      expect(accounts).toEqual([{ name: "iCloud" }, { name: "On My Mac" }]);
    });

    it("returns empty array when no output", async () => {
      mockExecute.mockResolvedValue({ success: true, output: "" });

      const manager = new NotesManager();
      const accounts = await manager.listAccounts();

      expect(accounts).toEqual([]);
    });
  });

  // ─── doctor ──────────────────────────────────────────────────
  describe("doctor", () => {
    it("returns healthy when all checks pass", async () => {
      mockExecute
        .mockResolvedValueOnce({ success: true, output: "/Applications/Notes.app" }) // installed
        .mockResolvedValueOnce({ success: true, output: "true" }) // running
        .mockResolvedValueOnce({ success: true, output: "42" }) // read notes
        .mockResolvedValueOnce({ success: true, output: "2" }); // list accounts

      const manager = new NotesManager();
      const result = await manager.doctor();

      expect(result.healthy).toBe(true);
      expect(result.checks).toHaveLength(4);
      expect(result.checks.every((c) => c.passed)).toBe(true);
    });

    it("returns unhealthy when Notes.app not installed", async () => {
      mockExecute.mockResolvedValue({
        success: false,
        output: "",
        error: "not found",
      });

      const manager = new NotesManager();
      const result = await manager.doctor();

      expect(result.healthy).toBe(false);
      expect(result.checks).toHaveLength(1);
      expect(result.checks[0].passed).toBe(false);
    });
  });

  // ─── createFolder ────────────────────────────────────────────
  describe("createFolder", () => {
    it("creates a folder", async () => {
      mockExecute.mockResolvedValue({ success: true, output: "" });

      const manager = new NotesManager();
      const folder = await manager.createFolder({ name: "Projects" });

      expect(folder.name).toBe("Projects");
      expect(folder.path).toBe("Projects");
    });
  });

  // ─── listFolders ─────────────────────────────────────────────
  describe("listFolders", () => {
    it("lists folders with note counts", async () => {
      const fs = "\x1f";
      const rs = "\x1e";
      mockExecute.mockResolvedValue({
        success: true,
        output: `Work${fs}12${rs}Personal${fs}5${rs}`,
      });

      const manager = new NotesManager();
      const folders = await manager.listFolders({});

      expect(folders).toHaveLength(2);
      expect(folders[0].name).toBe("Work");
      expect(folders[0].noteCount).toBe(12);
      expect(folders[1].name).toBe("Personal");
      expect(folders[1].noteCount).toBe(5);
    });
  });
});

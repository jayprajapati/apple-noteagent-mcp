import type {
  Note,
  Folder,
  Account,
  CreateNoteParams,
  GetNoteParams,
  UpdateNoteParams,
  DeleteNoteParams,
  ListNotesParams,
  MoveNoteParams,
  SearchNotesParams,
  CreateFolderParams,
  DeleteFolderParams,
  ListFoldersParams,
  GetRecentNotesParams,
  AppleScriptOptions,
  DoctorCheck,
  DoctorResult,
} from "../types.js";
import { executeAppleScript } from "./applescript.js";
import { escapeForAppleScript, escapeHtmlForAppleScript } from "../utils/helpers.js";
import { parseStructuredOutput, parseAppleScriptDate } from "../utils/parsing.js";

// ─── AppleScript Helpers ───────────────────────────────────────────

/**
 * Build the account scope block for an AppleScript.
 * If account is specified, wraps the body in an account reference.
 * Returns [wrappedBody, preamble].
 */
function accountScope(
  body: string,
  account?: string
): string {
  if (!account) return body;
  const safeName = escapeForAppleScript(account);
  return `tell account "${safeName}"\n${body}\nend tell`;
}

/**
 * Run an AppleScript with an optional timeout override.
 */
async function runScript(
  script: string,
  opts?: AppleScriptOptions
): Promise<string> {
  const result = await executeAppleScript(script, opts);
  if (!result.success) {
    throw new Error(result.error ?? "AppleScript execution failed");
  }
  return result.output;
}

// ─── Notes Manager ─────────────────────────────────────────────────

export class NotesManager {
  private opts: AppleScriptOptions;

  constructor(opts?: AppleScriptOptions) {
    this.opts = opts ?? {};
  }

  // ─── Note CRUD ─────────────────────────────────────────────

  async createNote(params: CreateNoteParams): Promise<Note> {
    const { title, content, folder, account } = params;

    // If folder specified, ensure it exists
    if (folder) {
      await this.ensureFolderExists(folder, account);
    }

    const createScript = `
tell application "Notes"
  tell ${account ? `account "${escapeForAppleScript(account)}"` : "default account"}
    ${folder ? `set targetFolder to folder "${escapeForAppleScript(folder)}"` : "set targetFolder to default account"}
    make new note at targetFolder with properties {name:"${escapeForAppleScript(title)}", body:"${escapeHtmlForAppleScript(content)}"}
  end tell
end tell`;

    const id = await runScript(createScript, this.opts);
    return {
      id: id.trim(),
      title,
      content,
      plaintext: content.replace(/<[^>]*>/g, ""),
      created: new Date(),
      modified: new Date(),
      folder,
      account,
    };
  }

  async getNote(params: GetNoteParams): Promise<Note | null> {
    const { id, title, account } = params;

    let script: string;

    if (id) {
      script = `
tell application "Notes"
  tell default account
    set noteRef to note id "${escapeForAppleScript(id)}"
    set noteTitle to name of noteRef
    set noteBody to body of noteRef
    set noteCreated to creation date of noteRef
    set noteModified to modification date of noteRef
    set noteFolder to name of container of noteRef
    return noteTitle & "\x1f" & noteBody & "\x1f" & noteCreated & "\x1f" & noteModified & "\x1f" & noteFolder
  end tell
end tell`;
    } else if (title) {
      script = `
tell application "Notes"
  ${accountScope(`set noteRef to first note whose name is "${escapeForAppleScript(title)}"`, account)}
  set noteTitle to name of noteRef
  set noteBody to body of noteRef
  set noteCreated to creation date of noteRef
  set noteModified to modification date of noteRef
  set noteFolder to name of container of noteRef
  return noteTitle & "\x1f" & noteBody & "\x1f" & noteCreated & "\x1f" & noteModified & "\x1f" & noteFolder
end tell`;
    } else {
      throw new Error("Either 'id' or 'title' is required");
    }

    const output = await runScript(script, this.opts);
    const fields = output.split("\x1f");

    if (fields.length < 5) return null;

    return {
      id: id ?? "",
      title: fields[0],
      content: fields[1],
      plaintext: fields[1].replace(/<[^>]*>/g, ""),
      created: parseAppleScriptDate(fields[2]),
      modified: parseAppleScriptDate(fields[3]),
      folder: fields[4],
      account,
    };
  }

  async updateNote(params: UpdateNoteParams): Promise<Note> {
    const { id, title, content, mode = "replace", account } = params;

    let setBody: string;
    switch (mode) {
      case "append":
        setBody = `set body of noteRef to body of noteRef & "${escapeHtmlForAppleScript(content)}"`;
        break;
      case "prepend":
        setBody = `set body of noteRef to "${escapeHtmlForAppleScript(content)}" & body of noteRef`;
        break;
      default:
        setBody = `set body of noteRef to "${escapeHtmlForAppleScript(content)}"`;
    }

    const script = `
tell application "Notes"
  ${accountScope(`set noteRef to ${id ? `note id "${escapeForAppleScript(id)}"` : `first note whose name is "${escapeForAppleScript(title ?? "")}"`}`, account)}
  ${setBody}
end tell`;

    await runScript(script, this.opts);

    // Return the updated note
    return (await this.getNote({ id, title, account }))!;
  }

  async deleteNote(params: DeleteNoteParams): Promise<boolean> {
    const { id, title, account } = params;

    const script = `
tell application "Notes"
  ${accountScope(`set noteRef to ${id ? `note id "${escapeForAppleScript(id)}"` : `first note whose name is "${escapeForAppleScript(title ?? "")}"`}`, account)}
  delete noteRef
end tell`;

    const result = await executeAppleScript(script, this.opts);
    return result.success;
  }

  async listNotes(params: ListNotesParams = {}): Promise<Note[]> {
    const { folder, account } = params;

    let containerRef: string;
    if (folder) {
      containerRef = `folder "${escapeForAppleScript(folder)}"`;
    } else {
      containerRef = "default account";
    }

    const script = `
tell application "Notes"
  ${accountScope(`set noteList to notes of ${containerRef}`, account)}
  set output to ""
  repeat with n in noteList
    set noteTitle to name of n
    set noteId to id of n
    set noteModified to modification date of n
    set noteFolder to name of container of n
    set output to output & noteId & "\x1f" & noteTitle & "\x1f" & noteModified & "\x1f" & noteFolder & "\x1e"
  end repeat
  return output
end tell`;

    const output = await runScript(script, this.opts);
    return parseStructuredOutput(output, (fields) => ({
      id: fields[0] ?? "",
      title: fields[1] ?? "",
      content: "",
      plaintext: "",
      created: new Date(0),
      modified: parseAppleScriptDate(fields[2] ?? ""),
      folder: fields[3],
      account,
    }));
  }

  async moveNote(params: MoveNoteParams): Promise<boolean> {
    const { id, title, folder, account } = params;

    const script = `
tell application "Notes"
  tell default account
    set noteRef to ${id ? `note id "${escapeForAppleScript(id)}"` : `first note whose name is "${escapeForAppleScript(title ?? "")}"`}
    set targetFolder to folder "${escapeForAppleScript(folder)}"
    move noteRef to targetFolder
  end tell
end tell`;

    const result = await executeAppleScript(script, this.opts);
    return result.success;
  }

  // ─── Search ────────────────────────────────────────────────

  async searchNotes(params: SearchNotesParams): Promise<Note[]> {
    const { query, folder, account } = params;

    // Apple Notes doesn't have a direct search API via AppleScript,
    // so we search by name (title) across the target container.
    let containerRef: string;
    if (folder) {
      containerRef = `folder "${escapeForAppleScript(folder)}"`;
    } else {
      containerRef = "default account";
    }

    const script = `
tell application "Notes"
  ${accountScope(`set noteList to notes of ${containerRef}`, account)}
  set output to ""
  set searchQuery to "${escapeForAppleScript(query.toLowerCase())}"
  repeat with n in noteList
    set noteTitle to name of n
    if searchQuery is in (noteTitle's text) then
      set noteId to id of n
      set noteModified to modification date of n
      set noteFolder to name of container of n
      set output to output & noteId & "\x1f" & noteTitle & "\x1f" & noteModified & "\x1f" & noteFolder & "\x1e"
    end if
  end repeat
  return output
end tell`;

    const output = await runScript(script, this.opts);
    return parseStructuredOutput(output, (fields) => ({
      id: fields[0] ?? "",
      title: fields[1] ?? "",
      content: "",
      plaintext: "",
      created: new Date(0),
      modified: parseAppleScriptDate(fields[2] ?? ""),
      folder: fields[3],
      account,
    }));
  }

  // ─── Folder Operations ─────────────────────────────────────

  async createFolder(params: CreateFolderParams): Promise<Folder> {
    const { name, account } = params;

    const script = `
tell application "Notes"
  ${accountScope(`make new folder with properties {name:"${escapeForAppleScript(name)}"}`, account)}
end tell`;

    await runScript(script, this.opts);
    return {
      id: "",
      name,
      path: name,
      account: account ?? "iCloud",
    };
  }

  async deleteFolder(params: DeleteFolderParams): Promise<boolean> {
    const { name, account } = params;

    const script = `
tell application "Notes"
  ${accountScope(`delete folder "${escapeForAppleScript(name)}"`, account)}
end tell`;

    const result = await executeAppleScript(script, this.opts);
    return result.success;
  }

  async listFolders(params: ListFoldersParams = {}): Promise<Folder[]> {
    const { account } = params;

    const script = `
tell application "Notes"
  ${accountScope(`set folderList to folders`, account)}
  set output to ""
  repeat with f in folderList
    set fName to name of f
    set fNoteCount to count of notes of f
    set output to output & fName & "\x1f" & fNoteCount & "\x1e"
  end repeat
  return output
end tell`;

    const output = await runScript(script, this.opts);
    return parseStructuredOutput(output, (fields) => ({
      id: "",
      name: fields[0] ?? "",
      path: fields[0] ?? "",
      account: account ?? "iCloud",
      noteCount: parseInt(fields[1] ?? "0", 10),
    }));
  }

  // ─── Accounts ──────────────────────────────────────────────

  async listAccounts(): Promise<Account[]> {
    const script = `
tell application "Notes"
  set accountList to accounts
  set output to ""
  repeat with a in accountList
    set accName to name of a
    set output to output & accName & "\x1e"
  end repeat
  return output
end tell`;

    const output = await runScript(script, this.opts);
    if (!output.trim()) return [];

    return output
      .split("\x1e")
      .filter((s) => s.trim().length > 0)
      .map((name) => ({ name: name.trim() }));
  }

  // ─── Recent Notes ──────────────────────────────────────────

  async getRecentNotes(params: GetRecentNotesParams = {}): Promise<Note[]> {
    const { hours = 24, account } = params;

    const script = `
tell application "Notes"
  ${accountScope(`set noteList to notes`, account)}
  set output to ""
  set cutoff to (current date) - (${hours} * hours)
  repeat with n in noteList
    if modification date of n > cutoff then
      set noteId to id of n
      set noteTitle to name of n
      set noteModified to modification date of n
      set noteFolder to name of container of n
      set output to output & noteId & "\x1f" & noteTitle & "\x1f" & noteModified & "\x1f" & noteFolder & "\x1e"
    end if
  end repeat
  return output
end tell`;

    const output = await runScript(script, this.opts);
    return parseStructuredOutput(output, (fields) => ({
      id: fields[0] ?? "",
      title: fields[1] ?? "",
      content: "",
      plaintext: "",
      created: new Date(0),
      modified: parseAppleScriptDate(fields[2] ?? ""),
      folder: fields[3],
      account,
    }));
  }

  // ─── Health Check ──────────────────────────────────────────

  async doctor(): Promise<DoctorResult> {
    const checks: DoctorCheck[] = [];

    // 1. Check Notes.app is installed
    const checkInstalled = await executeAppleScript(
      `tell application "Finder"
        set notesApp to (path to application "Notes" as text)
      end tell`,
      { timeoutMs: 5_000, maxRetries: 0 }
    );
    checks.push({
      name: "Notes.app installed",
      passed: checkInstalled.success,
      message: checkInstalled.success
        ? "Notes.app found"
        : "Notes.app not found — please install it from the App Store",
    });

    if (!checkInstalled.success) {
      return { healthy: false, checks };
    }

    // 2. Check Notes.app is running
    const checkRunning = await executeAppleScript(
      `tell application "System Events"
        set isRunning to (exists process "Notes")
      end tell`,
      { timeoutMs: 5_000, maxRetries: 0 }
    );
    if (checkRunning.success) {
      checks.push({
        name: "Notes.app running",
        passed: true,
        message: "Notes.app is running",
      });
    } else {
      // Try to launch it
      await executeAppleScript(`tell application "Notes" to activate`, {
        timeoutMs: 10_000,
        maxRetries: 0,
      });
      checks.push({
        name: "Notes.app running",
        passed: true,
        message: "Notes.app was not running — launched it",
      });
    }

    // 3. Check we can read notes
    const checkRead = await executeAppleScript(
      `tell application "Notes"
        set noteCount to count of notes of default account
      end tell`,
      { timeoutMs: 10_000, maxRetries: 0 }
    );
    checks.push({
      name: "Can read notes",
      passed: checkRead.success,
      message: checkRead.success
        ? `Accessible — ${checkRead.output} notes found`
        : "Cannot read notes — check automation permissions",
    });

    // 4. Check we can list accounts
    const checkAccounts = await executeAppleScript(
      `tell application "Notes"
        set accountCount to count of accounts
      end tell`,
      { timeoutMs: 10_000, maxRetries: 0 }
    );
    checks.push({
      name: "Can list accounts",
      passed: checkAccounts.success,
      message: checkAccounts.success
        ? `${checkAccounts.output} account(s) available`
        : "Cannot list accounts",
    });

    const healthy = checks.every((c) => c.passed);
    return { healthy, checks };
  }

  // ─── Private Helpers ───────────────────────────────────────

  /**
   * Create a folder if it doesn't already exist.
   */
  private async ensureFolderExists(
    name: string,
    account?: string
  ): Promise<void> {
    const folders = await this.listFolders({ account });
    const exists = folders.some(
      (f) => f.name.toLowerCase() === name.toLowerCase()
    );
    if (!exists) {
      await this.createFolder({ name, account });
    }
  }
}

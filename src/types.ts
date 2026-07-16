// ─── Apple Notes Data Models ───────────────────────────────────────

export interface Note {
  id: string;
  title: string;
  content: string;
  plaintext: string;
  created: Date;
  modified: Date;
  folder?: string;
  account?: string;
}

export interface Folder {
  id: string;
  name: string;
  path: string;
  account: string;
  noteCount?: number;
}

export interface Account {
  name: string;
  id?: string;
}

// ─── AppleScript Execution ─────────────────────────────────────────

export interface AppleScriptOptions {
  timeoutMs?: number;
  maxRetries?: number;
  retryDelayMs?: number;
}

export interface AppleScriptResult {
  success: boolean;
  output: string;
  error?: string;
}

// ─── Tool Parameters ───────────────────────────────────────────────

export interface CreateNoteParams {
  title: string;
  content: string;
  folder?: string;
  account?: string;
}

export interface GetNoteParams {
  id?: string;
  title?: string;
  account?: string;
}

export interface UpdateNoteParams {
  id?: string;
  title?: string;
  content: string;
  mode?: "replace" | "append" | "prepend";
  account?: string;
}

export interface DeleteNoteParams {
  id?: string;
  title?: string;
  account?: string;
}

export interface ListNotesParams {
  folder?: string;
  account?: string;
}

export interface MoveNoteParams {
  id?: string;
  title?: string;
  folder: string;
  account?: string;
}

export interface SearchNotesParams {
  query: string;
  folder?: string;
  account?: string;
}

export interface CreateFolderParams {
  name: string;
  account?: string;
}

export interface DeleteFolderParams {
  name: string;
  account?: string;
}

export interface ListFoldersParams {
  account?: string;
}

export interface ListAccountsParams {}

export interface GetRecentNotesParams {
  hours?: number;
  account?: string;
}

// ─── Developer Workflow Types ──────────────────────────────────────

export type DevNoteTemplate = "standup" | "debug" | "commit" | "snippet";

export interface CreateDevNoteParams {
  template: DevNoteTemplate;
  title?: string;
  content?: string;
  folder?: string;
  account?: string;
}

export interface CreateSnippetNoteParams {
  code: string;
  language: string;
  title?: string;
  context?: string;
  folder?: string;
  account?: string;
}

// ─── Doctor / Health Check ─────────────────────────────────────────

export interface DoctorCheck {
  name: string;
  passed: boolean;
  message: string;
}

export interface DoctorResult {
  healthy: boolean;
  checks: DoctorCheck[];
}

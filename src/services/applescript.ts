import { execFileSync } from "child_process";
import type { AppleScriptOptions, AppleScriptResult } from "../types.js";

const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_RETRY_DELAY_MS = 500;
const MAX_BUFFER = 64 * 1024 * 1024; // 64MB for large exports

/**
 * Error patterns that should NOT be retried.
 */
const NON_RETRYABLE_PATTERNS = [
  /not found/i,
  /doesn't exist/i,
  /can't set/i,
  /permission denied/i,
  /access denied/i,
  /unable to/i,
  /invalid (account|folder)/i,
  /does not contain an object/i,
  /can't make/i,
  /account.*doesn't exist/i,
  /note.*doesn't exist/i,
  /folder.*doesn't exist/i,
];

/**
 * Execute an AppleScript via osascript.
 *
 * Scripts are fed via stdin (not as an argument) to avoid ARG_MAX
 * limits with large note content.
 */
export async function executeAppleScript(
  script: string,
  options: AppleScriptOptions = {}
): Promise<AppleScriptResult> {
  const {
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maxRetries = DEFAULT_MAX_RETRIES,
    retryDelayMs = DEFAULT_RETRY_DELAY_MS,
  } = options;

  const debug = process.env.DEBUG === "1" || process.env.NOTEAGENT_DEBUG === "1";

  let lastError: string | undefined;
  let attempts = 0;

  while (attempts <= maxRetries) {
    attempts++;
    try {
      if (debug) {
        process.stderr.write(`[NoteAgent] AppleScript attempt ${attempts}\n`);
        process.stderr.write(`[NoteAgent] Script:\n${script}\n`);
      }

      const output = execFileSync("osascript", ["-"], {
        input: script,
        timeout: timeoutMs,
        killSignal: "SIGKILL",
        maxBuffer: MAX_BUFFER,
        encoding: "utf-8",
        stdio: ["pipe", "pipe", "pipe"],
      });

      if (debug) {
        process.stderr.write(`[NoteAgent] Output: ${output.substring(0, 500)}\n`);
      }

      return { success: true, output: output.trim() };
    } catch (error: unknown) {
      const err = error as {
        message?: string;
        stderr?: string | Buffer;
        stdout?: string | Buffer;
        status?: number;
      };

      const stderrText =
        err.stderr instanceof Buffer
          ? err.stderr.toString("utf-8")
          : (err.stderr ?? "");
      const stdoutText =
        err.stdout instanceof Buffer
          ? err.stdout.toString("utf-8")
          : (err.stdout ?? "");
      const rawMessage = stderrText || stdoutText || err.message || "Unknown error";

      // Classify error
      lastError = classifyError(rawMessage);

      if (debug) {
        process.stderr.write(
          `[NoteAgent] Error on attempt ${attempts}: ${lastError}\n`
        );
      }

      // Don't retry on expected failures (note not found, permission denied, etc.)
      const isNonRetryable = NON_RETRYABLE_PATTERNS.some((pattern) =>
        pattern.test(lastError)
      );
      if (isNonRetryable) {
        break;
      }

      // Don't retry on last attempt
      if (attempts > maxRetries) {
        break;
      }

      // Exponential backoff: 500ms, 1000ms, ...
      const delay = retryDelayMs * Math.pow(2, attempts - 1);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  return {
    success: false,
    output: "",
    error: lastError ?? "AppleScript execution failed",
  };
}

/**
 * Classify an AppleScript error into a human-readable message.
 */
function classifyError(rawError: string): string {
  // Permission errors
  if (/not allowed to|permission denied|automation/i.test(rawError)) {
    return (
      "Apple Notes access denied. Please grant accessibility/automation permissions:\n" +
      "System Settings → Privacy & Security → Automation → allow Terminal/your IDE"
    );
  }

  // Notes.app not running
  if (/not running|application isn't running|can't get application/i.test(rawError)) {
    return "Apple Notes is not running. Please open Notes.app and try again.";
  }

  // Timeout
  if (/timed? out|signal/i.test(rawError)) {
    return "AppleScript timed out. The operation may be too complex or Notes.app is unresponsive.";
  }

  // Note not found
  if (/doesn't exist|not found|can't find/i.test(rawError)) {
    // Try to extract what wasn't found
    const match = rawError.match(/"([^"]+)"/);
    if (match) {
      return `Not found: ${match[1]}`;
    }
    return "The requested note or folder was not found.";
  }

  // Generic error - return cleaned up version
  const cleaned = rawError.replace(/AppleScript error:/i, "").trim();
  return cleaned || "Unknown AppleScript error";
}

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { executeAppleScript } from "../../src/services/applescript.js";
import * as child_process from "child_process";

// Mock execFileSync
vi.mock("child_process", () => ({
  execFileSync: vi.fn(),
}));

const mockExec = vi.mocked(child_process.execFileSync);

beforeEach(() => {
  mockExec.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("executeAppleScript", () => {
  it("returns success with output on successful execution", async () => {
    mockExec.mockReturnValue("Hello from AppleScript");

    const result = await executeAppleScript('return "Hello from AppleScript"');

    expect(result.success).toBe(true);
    expect(result.output).toBe("Hello from AppleScript");
    expect(result.error).toBeUndefined();
  });

  it("trims output whitespace", async () => {
    mockExec.mockReturnValue("  output  \n");

    const result = await executeAppleScript('return "output"');

    expect(result.output).toBe("output");
  });

  it("passes script via stdin (not as argument)", async () => {
    mockExec.mockReturnValue("ok");

    await executeAppleScript('tell application "Notes" to return "ok"');

    expect(mockExec).toHaveBeenCalledWith("osascript", ["-"], {
      input: 'tell application "Notes" to return "ok"',
      timeout: 30_000,
      killSignal: "SIGKILL",
      maxBuffer: 64 * 1024 * 1024,
      encoding: "utf-8",
      stdio: ["pipe", "pipe", "pipe"],
    });
  });

  it("retries on transient failure then succeeds", async () => {
    const transientError = new Error("timeout") as any;
    transientError.stderr = "AppleScript timed out";

    mockExec
      .mockImplementationOnce(() => {
        throw transientError;
      })
      .mockReturnValue("success");

    const result = await executeAppleScript('return "ok"', {
      maxRetries: 1,
      retryDelayMs: 10,
    });

    expect(result.success).toBe(true);
    expect(result.output).toBe("success");
    expect(mockExec).toHaveBeenCalledTimes(2);
  });

  it("does not retry on non-retryable errors", async () => {
    const notFoundError = new Error("doesn't exist") as any;
    notFoundError.stderr = "Note \"Missing\" doesn't exist";

    mockExec.mockImplementation(() => {
      throw notFoundError;
    });

    const result = await executeAppleScript('return "ok"', {
      maxRetries: 3,
      retryDelayMs: 10,
    });

    expect(result.success).toBe(false);
    // classifyError extracts the quoted name from the raw message
    expect(result.error).toContain("Missing");
    // Should only be called once (no retries for non-retryable)
    expect(mockExec).toHaveBeenCalledTimes(1);
  });

  it("does not retry on permission denied", async () => {
    const permError = new Error("not allowed") as any;
    permError.stderr = "not allowed to send Apple events";

    mockExec.mockImplementation(() => {
      throw permError;
    });

    const result = await executeAppleScript('return "ok"', {
      maxRetries: 3,
      retryDelayMs: 10,
    });

    expect(result.success).toBe(false);
    expect(mockExec).toHaveBeenCalledTimes(1);
  });

  it("gives up after max retries exceeded", async () => {
    const error = new Error("connection lost") as any;
    error.stderr = "connection lost";

    mockExec.mockImplementation(() => {
      throw error;
    });

    const result = await executeAppleScript('return "ok"', {
      maxRetries: 2,
      retryDelayMs: 10,
    });

    expect(result.success).toBe(false);
    // 1 initial + 2 retries = 3 calls
    expect(mockExec).toHaveBeenCalledTimes(3);
  });

  it("classifies permission errors", async () => {
    const error = new Error("denied") as any;
    error.stderr = "not allowed to send Apple events to Notes";

    mockExec.mockImplementation(() => {
      throw error;
    });

    const result = await executeAppleScript('return "ok"', { maxRetries: 0 });

    expect(result.success).toBe(false);
    expect(result.error).toContain("access denied");
    expect(result.error).toContain("System Settings");
  });

  it("classifies timeout errors", async () => {
    const error = new Error("signal: SIGKILL") as any;
    error.stderr = "execution timed out";

    mockExec.mockImplementation(() => {
      throw error;
    });

    const result = await executeAppleScript('return "ok"', { maxRetries: 0 });

    expect(result.success).toBe(false);
    expect(result.error).toContain("timed out");
  });

  it("classifies not-found errors with quoted name", async () => {
    const error = new Error("not found") as any;
    error.stderr = 'Can\'t find note "My Missing Note"';

    mockExec.mockImplementation(() => {
      throw error;
    });

    const result = await executeAppleScript('return "ok"', { maxRetries: 0 });

    expect(result.success).toBe(false);
    expect(result.error).toContain("My Missing Note");
  });

  it("uses custom timeout from options", async () => {
    mockExec.mockReturnValue("ok");

    await executeAppleScript('return "ok"', { timeoutMs: 60_000 });

    expect(mockExec).toHaveBeenCalledWith(
      "osascript",
      ["-"],
      expect.objectContaining({ timeout: 60_000 })
    );
  });

  it("handles Buffer stderr", async () => {
    const error = new Error("failed") as any;
    error.stderr = Buffer.from("some error in buffer");

    mockExec.mockImplementation(() => {
      throw error;
    });

    const result = await executeAppleScript('return "ok"', { maxRetries: 0 });

    expect(result.success).toBe(false);
    expect(result.error).toContain("some error in buffer");
  });
});

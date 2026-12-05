import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { logEvent, logServerError } from "./log";

function lastLine(spy: { mock: { calls: unknown[][] } }) {
  const calls = spy.mock.calls;
  return JSON.parse(calls[calls.length - 1][0] as string);
}

describe("logServerError", () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("returns a 6-character reference from the unambiguous alphabet", () => {
    const reference = logServerError(new Error("boom"));
    expect(reference).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
  });

  it("writes one JSON line with the reference, context and error", () => {
    const reference = logServerError(new TypeError("boom"), { action: "signUp" });
    const line = lastLine(errorSpy);
    expect(line).toMatchObject({
      level: "error",
      reference,
      action: "signUp",
      error: { name: "TypeError", message: "boom" },
    });
    expect(typeof line.time).toBe("string");
  });

  it("redacts credentials from MongoDB connection strings in the message and stack", () => {
    const error = new Error(
      "connect failed: mongodb+srv://admin:hunter2@cluster0.example.net/db and mongodb://u:p@localhost",
    );
    logServerError(error);
    const raw = errorSpy.mock.calls[0][0] as string;
    expect(raw).not.toContain("hunter2");
    expect(raw).not.toContain("admin:");
    expect(raw).not.toContain("u:p@");
    const line = JSON.parse(raw);
    expect(line.error.message).toBe(
      "connect failed: mongodb+srv://***@cluster0.example.net/db and mongodb://***@localhost",
    );
    expect(line.error.stack).toContain("mongodb+srv://***@");
  });

  it("handles thrown values that aren't errors", () => {
    logServerError("plain string");
    expect(lastLine(errorSpy).error).toMatchObject({ name: "Error", message: "plain string" });
  });
});

describe("logEvent", () => {
  let infoSpy: ReturnType<typeof vi.spyOn>;
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("logs ordinary events at info level", () => {
    logEvent("auth.signin", { userId: "u1" });
    expect(warnSpy).not.toHaveBeenCalled();
    expect(lastLine(infoSpy)).toMatchObject({ level: "info", event: "auth.signin", userId: "u1" });
  });

  it.each(["auth.signin.failed", "auth.signin.blocked"])("logs %s at warn level", (event) => {
    logEvent(event, { ip: "1.2.3.4" });
    expect(infoSpy).not.toHaveBeenCalled();
    expect(lastLine(warnSpy)).toMatchObject({ level: "warn", event, ip: "1.2.3.4" });
  });
});

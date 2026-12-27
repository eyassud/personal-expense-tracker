import { CredentialsSignin } from "@auth/core/errors";
import NextAuth, { type NextAuthConfig } from "next-auth";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "./auth";
import {
  createSession,
  deleteSession,
  isSessionActive,
} from "./lib/auth/session-store";

// Plain Node cannot load next-auth. The fake records the config it is given.
vi.mock("next-auth", async () => ({
  ...(await import("@auth/core/errors")),
  default: vi.fn(() => ({})),
}));
vi.mock("next-auth/providers/credentials", () => ({ default: vi.fn() }));
vi.mock("./lib/auth/credentials", () => ({ verifyCredentials: vi.fn() }));
vi.mock("./lib/auth/session-store", () => ({
  createSession: vi.fn(),
  deleteSession: vi.fn(),
  isSessionActive: vi.fn(),
}));

const config = vi.mocked(NextAuth).mock.calls[0][0] as NextAuthConfig;
const readToken = (params: object) => config.callbacks!.jwt!(params as never);
const TOKEN = { sub: "user-1", sid: "sid-1" };

beforeEach(() => {
  vi.resetAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("token", () => {
  it("starts a stored session at login and holds only the two IDs", async () => {
    vi.mocked(createSession).mockResolvedValue("new-sid");
    const token = await readToken({
      token: { sub: "user-1", name: "Ada", email: "ada@example.com" },
      user: { id: "user-1", name: "Ada" },
    });
    expect(token).toEqual({ sub: "user-1", sid: "new-sid" });
    expect(createSession).toHaveBeenCalledExactlyOnceWith("user-1");
  });

  it("stays valid while the stored session is active", async () => {
    vi.mocked(isSessionActive).mockResolvedValue(true);
    expect(await readToken({ token: TOKEN })).toEqual(TOKEN);
    expect(isSessionActive).toHaveBeenCalledWith("user-1", "sid-1");
    expect(createSession).not.toHaveBeenCalled();
  });

  it("ends when the stored session was revoked", async () => {
    vi.mocked(isSessionActive).mockResolvedValue(false);
    expect(await readToken({ token: TOKEN })).toBeNull();
  });

  it("ignores data the browser sends with an update", async () => {
    vi.mocked(isSessionActive).mockResolvedValue(true);
    const token = await readToken({
      token: TOKEN,
      trigger: "update",
      session: { sub: "user-2", user: { id: "user-2" } },
    });
    expect(token).toEqual(TOKEN);
  });
});

describe("session", () => {
  it("exposes only the expiry and the user's ID", async () => {
    const expires = "2026-12-08T10:00:00.000Z";
    const session = await config.callbacks!.session!({
      session: { expires, user: { name: "Ada", email: "ada@example.com" } },
      token: TOKEN,
    } as never);
    expect(session).toEqual({ expires, user: { id: "user-1" } });
  });
});

describe("sign out", () => {
  it("deletes the stored session", async () => {
    await config.events!.signOut!({ token: TOKEN });
    expect(deleteSession).toHaveBeenCalledExactlyOnceWith("sid-1");
  });

  it("does not fail when the cookie could not be read", async () => {
    await config.events!.signOut!({ token: null });
    expect(deleteSession).toHaveBeenCalledExactlyOnceWith(undefined);
  });
});

describe("logging", () => {
  it("logs faults but not wrong passwords", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    config.logger!.error!(new CredentialsSignin());
    expect(log).not.toHaveBeenCalled();
    const fault = new Error("database down");
    config.logger!.error!(fault);
    expect(log).toHaveBeenCalledExactlyOnceWith(fault);
  });
});

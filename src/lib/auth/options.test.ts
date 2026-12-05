import type { JWT } from "next-auth/jwt";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { clear, hit, isLimited, LIMITS } from "@/lib/auth/rate-limit";
import { createSessionRecord, deleteSessionRecord } from "@/lib/auth/session";
import { verifyCredentials } from "@/lib/data/auth";
import { logEvent, logServerError } from "@/lib/log";

import { authOptions, RATE_LIMITED_ERROR } from "./options";

vi.mock("@/lib/auth/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/rate-limit")>();
  return { ...actual, isLimited: vi.fn(), hit: vi.fn(), clear: vi.fn() };
});
vi.mock("@/lib/auth/session", () => ({
  SESSION_MAX_AGE_MS: 30 * 24 * 60 * 60 * 1000,
  createSessionRecord: vi.fn(),
  deleteSessionRecord: vi.fn(),
}));
vi.mock("@/lib/data/auth", () => ({ verifyCredentials: vi.fn() }));
vi.mock("@/lib/log", () => ({ logEvent: vi.fn(), logServerError: vi.fn() }));

type Authorize = (
  credentials: Record<string, string> | undefined,
  req: { headers?: Record<string, string> },
) => Promise<unknown>;

const provider = authOptions.providers[0] as unknown as { options: { authorize: Authorize } };
const authorize = provider.options.authorize;
const callbacks = authOptions.callbacks!;

const IP = "203.0.113.7";
const req = { headers: { "x-forwarded-for": IP, "user-agent": "Mozilla/5.0" } };
const USER = { id: "64b7f0c2a1b2c3d4e5f60718", name: "Ada", email: "ada@example.com" };

beforeEach(() => {
  vi.mocked(isLimited).mockResolvedValue(false);
  vi.mocked(createSessionRecord).mockResolvedValue("new-sid");
});

describe("config", () => {
  it("uses JWT sessions capped at the server-side session lifetime", () => {
    expect(authOptions.session).toEqual({ strategy: "jwt", maxAge: 30 * 24 * 60 * 60 });
    expect(authOptions.debug).toBe(false);
  });
});

describe("authorize", () => {
  it("returns null for invalid input without touching rate limits", async () => {
    await expect(authorize({ email: "not-an-email", password: "x" }, req)).resolves.toBeNull();
    await expect(authorize(undefined, req)).resolves.toBeNull();
    expect(isLimited).not.toHaveBeenCalled();
    expect(verifyCredentials).not.toHaveBeenCalled();
  });

  it("passes only the normalized email and password to verifyCredentials", async () => {
    vi.mocked(verifyCredentials).mockResolvedValue(USER);
    await authorize(
      {
        email: " Ada@Example.com ",
        password: "pw",
        csrfToken: "token",
        callbackUrl: "/app",
      },
      req,
    );
    expect(verifyCredentials).toHaveBeenCalledWith({ email: "ada@example.com", password: "pw" });
  });

  it("checks both the per-email-and-IP and per-IP limits", async () => {
    vi.mocked(verifyCredentials).mockResolvedValue(USER);
    await authorize({ email: "ada@example.com", password: "pw" }, req);
    expect(isLimited).toHaveBeenCalledWith(
      `signin:email-ip:ada@example.com|${IP}`,
      LIMITS.signInPerEmailAndIp,
    );
    expect(isLimited).toHaveBeenCalledWith(`signin:ip:${IP}`, LIMITS.signInPerIp);
  });

  it.each([
    ["the per-email-and-IP limit", [true, false]],
    ["the per-IP limit", [false, true]],
  ])("throws rate_limited when %s is reached", async (_label, [emailIp, ip]) => {
    vi.mocked(isLimited).mockResolvedValueOnce(emailIp).mockResolvedValueOnce(ip);
    await expect(authorize({ email: "ada@example.com", password: "pw" }, req)).rejects.toThrow(
      RATE_LIMITED_ERROR,
    );
    expect(verifyCredentials).not.toHaveBeenCalled();
    expect(logEvent).toHaveBeenCalledWith("auth.signin.blocked", { ip: IP });
  });

  it("counts a failed sign-in against both limits and returns null", async () => {
    vi.mocked(verifyCredentials).mockResolvedValue(null);
    await expect(authorize({ email: "ada@example.com", password: "pw" }, req)).resolves.toBeNull();
    expect(hit).toHaveBeenCalledWith(
      `signin:email-ip:ada@example.com|${IP}`,
      LIMITS.signInPerEmailAndIp,
    );
    expect(hit).toHaveBeenCalledWith(`signin:ip:${IP}`, LIMITS.signInPerIp);
    expect(createSessionRecord).not.toHaveBeenCalled();
    expect(logEvent).toHaveBeenCalledWith("auth.signin.failed", { ip: IP });
  });

  it("on success clears the per-email limit, creates a session and returns the user with sid", async () => {
    vi.mocked(verifyCredentials).mockResolvedValue(USER);
    await expect(authorize({ email: "ada@example.com", password: "pw" }, req)).resolves.toEqual({
      ...USER,
      sid: "new-sid",
    });
    expect(clear).toHaveBeenCalledWith(`signin:email-ip:ada@example.com|${IP}`);
    expect(hit).not.toHaveBeenCalled();
    expect(createSessionRecord).toHaveBeenCalledWith(USER.id, "Mozilla/5.0");
    expect(logEvent).toHaveBeenCalledWith("auth.signin", { userId: USER.id, ip: IP });
  });

  it("never logs the password", async () => {
    vi.mocked(verifyCredentials).mockResolvedValue(null);
    await authorize({ email: "ada@example.com", password: "super-secret-pw" }, req);
    expect(JSON.stringify(vi.mocked(logEvent).mock.calls)).not.toContain("super-secret-pw");
  });

  it('uses the "local" bucket when there are no IP headers', async () => {
    vi.mocked(verifyCredentials).mockResolvedValue(USER);
    await authorize({ email: "ada@example.com", password: "pw" }, {});
    expect(isLimited).toHaveBeenCalledWith("signin:ip:local", LIMITS.signInPerIp);
  });
});

describe("jwt callback", () => {
  const jwt = callbacks.jwt as unknown as (args: { token: JWT; user?: unknown }) => Promise<JWT>;

  it("copies identity and sid from the user right after sign-in, dropping picture", async () => {
    const token = await jwt({
      token: { picture: "https://example.com/p.png" } as JWT,
      user: { ...USER, sid: "sid-1" },
    });
    expect(token).toEqual({ sub: USER.id, sid: "sid-1", name: "Ada", email: "ada@example.com" });
  });

  it("returns the token unchanged on later calls", async () => {
    const existing = { sub: USER.id, sid: "sid-1", name: "Ada", email: "ada@example.com" } as JWT;
    await expect(jwt({ token: existing })).resolves.toBe(existing);
  });
});

describe("session callback", () => {
  const session = callbacks.session as unknown as (args: {
    session: { expires: string; user?: unknown };
    token: JWT;
  }) => Promise<unknown>;

  it("exposes identity only, never the session id", async () => {
    const result = await session({
      session: { expires: "2026-07-01T00:00:00.000Z", user: { image: "x" } },
      token: { sub: USER.id, sid: "secret-sid", name: "Ada", email: "ada@example.com" } as JWT,
    });
    expect(result).toEqual({
      expires: "2026-07-01T00:00:00.000Z",
      user: { id: USER.id, name: "Ada", email: "ada@example.com" },
    });
    expect(JSON.stringify(result)).not.toContain("secret-sid");
  });

  it("fills missing claims with empty strings", async () => {
    const result = await session({ session: { expires: "x" }, token: {} as JWT });
    expect(result).toEqual({ expires: "x", user: { id: "", name: "", email: "" } });
  });
});

describe("redirect callback", () => {
  const redirect = callbacks.redirect as unknown as (args: {
    url: string;
    baseUrl: string;
  }) => Promise<string>;
  const baseUrl = "http://localhost:3000";

  it.each([
    ["/app", "http://localhost:3000/app"],
    ["/app/settings", "http://localhost:3000/app/settings"],
    ["/app/expenses?month=2026-06", "http://localhost:3000/app/expenses?month=2026-06"],
    ["/sign-in", "http://localhost:3000/sign-in"],
    ["http://localhost:3000/app/settings", "http://localhost:3000/app/settings"],
  ])("allows %s", async (url, expected) => {
    await expect(redirect({ url, baseUrl })).resolves.toBe(expected);
  });

  it.each([
    "https://evil.example.com/app",
    "//evil.example.com/app",
    "http://localhost:3001/app",
    "/appx",
    "/",
    "/sign-up",
    "/api/auth/signout",
    "javascript:alert(1)",
    "http://[invalid",
  ])("sends %s to /app instead", async (url) => {
    await expect(redirect({ url, baseUrl })).resolves.toBe("http://localhost:3000/app");
  });
});

describe("signOut event", () => {
  const signOut = authOptions.events!.signOut as unknown as (args: {
    token: JWT | null;
  }) => Promise<void>;

  it("deletes the server-side session record", async () => {
    await signOut({ token: { sub: USER.id, sid: "sid-1" } as JWT });
    expect(deleteSessionRecord).toHaveBeenCalledWith(USER.id, "sid-1");
    expect(logEvent).toHaveBeenCalledWith("auth.signout", { userId: USER.id });
  });

  it("does nothing without a sub and sid", async () => {
    await signOut({ token: { sub: USER.id } as JWT });
    await signOut({ token: null });
    expect(deleteSessionRecord).not.toHaveBeenCalled();
  });
});

describe("logger", () => {
  const logger = authOptions.logger!;

  it("logs an Error through the redacting logger", () => {
    const error = new Error("boom");
    logger.error!("JWT_SESSION_ERROR", error as never);
    expect(logServerError).toHaveBeenCalledWith(error, {
      source: "next-auth",
      code: "JWT_SESSION_ERROR",
    });
  });

  it("logs only the nested error from metadata, never the rest", () => {
    const error = new Error("inner");
    logger.error!("SIGNIN_ERROR", { error, password: "pw" } as never);
    expect(logServerError).toHaveBeenCalledWith(error, { source: "next-auth", code: "SIGNIN_ERROR" });
  });

  it("creates an error from the code when there's no metadata", () => {
    logger.error!("SOME_CODE", undefined as never);
    const [error] = vi.mocked(logServerError).mock.calls[0];
    expect((error as Error).message).toBe("SOME_CODE");
  });

  it("logs warnings as events", () => {
    logger.warn!("NO_SECRET" as never);
    expect(logEvent).toHaveBeenCalledWith("next-auth.warning", { code: "NO_SECRET" });
  });
});

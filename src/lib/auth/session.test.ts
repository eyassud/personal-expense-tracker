import { createHash } from "node:crypto";

import { getToken } from "next-auth/jwt";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SessionModel } from "@/lib/db/models";

vi.mock("next-auth/jwt", () => ({ getToken: vi.fn() }));
vi.mock("next/headers", () => ({ headers: vi.fn(), cookies: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn(() => {
    throw new Error("NEXT_REDIRECT");
  }),
}));
// React.cache is per-request in RSC; outside it, make it a plain pass-through.
vi.mock("react", () => ({ cache: <T>(fn: T) => fn }));
vi.mock("@/lib/db/connect", () => ({ connectDB: vi.fn() }));
vi.mock("@/lib/env", () => ({ getAuthEnv: () => ({ NEXTAUTH_SECRET: "test-secret" }) }));
vi.mock("@/lib/db/models", () => ({
  SessionModel: {
    create: vi.fn(),
    deleteOne: vi.fn(),
    deleteMany: vi.fn(),
    updateOne: vi.fn(),
    findByTokenHash: vi.fn(),
  },
}));

const {
  createSessionRecord,
  deleteAllSessionRecords,
  deleteSessionRecord,
  getVerifiedUser,
  hashSessionId,
  requireUser,
  SESSION_MAX_AGE_MS,
} = await import("./session");

const NOW = new Date("2026-06-01T12:00:00.000Z");
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const USER_ID = "64b7f0c2a1b2c3d4e5f60718";
const SID = "a".repeat(64);
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

const model = vi.mocked(SessionModel);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  vi.mocked(headers).mockResolvedValue(new Headers({ "user-agent": "test" }) as never);
  vi.mocked(cookies).mockResolvedValue({
    getAll: () => [{ name: "next-auth.session-token", value: "jwt" }],
  } as never);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("hashSessionId", () => {
  it("returns the sha256 hex digest", () => {
    expect(hashSessionId(SID)).toBe(sha256(SID));
    expect(hashSessionId(SID)).toMatch(/^[a-f0-9]{64}$/);
  });
});

describe("createSessionRecord", () => {
  it("stores only the hash with a 30-day expiry and returns the raw id", async () => {
    const sid = await createSessionRecord(USER_ID, "Mozilla/5.0");

    expect(sid).toMatch(/^[a-f0-9]{64}$/);
    expect(model.create).toHaveBeenCalledWith({
      userId: USER_ID,
      tokenHash: sha256(sid),
      expiresAt: new Date(NOW.getTime() + 30 * DAY),
      lastSeenAt: NOW,
      userAgent: "Mozilla/5.0",
    });
    expect(JSON.stringify(model.create.mock.calls)).not.toContain(sid);
    expect(SESSION_MAX_AGE_MS).toBe(30 * DAY);
  });

  it("creates a new id for every sign-in", async () => {
    expect(await createSessionRecord(USER_ID)).not.toBe(await createSessionRecord(USER_ID));
  });
});

describe("deleteSessionRecord / deleteAllSessionRecords", () => {
  it("deletes one session scoped to its owner", async () => {
    await deleteSessionRecord(USER_ID, SID);
    expect(model.deleteOne).toHaveBeenCalledWith({ userId: USER_ID, tokenHash: sha256(SID) });
  });

  it("deletes every session of the user", async () => {
    await deleteAllSessionRecords(USER_ID);
    expect(model.deleteMany).toHaveBeenCalledWith({ userId: USER_ID });
  });
});

describe("getVerifiedUser / requireUser", () => {
  function tokenIs(token: unknown) {
    vi.mocked(getToken).mockResolvedValue(token as never);
  }

  function recordIs(record: unknown) {
    model.findByTokenHash.mockResolvedValue(record as never);
  }

  const record = (lastSeenAgoMs: number | undefined, userId = USER_ID) => ({
    _id: "session-1",
    userId,
    createdAt: new Date(NOW.getTime() - 2 * DAY),
    lastSeenAt: lastSeenAgoMs === undefined ? undefined : new Date(NOW.getTime() - lastSeenAgoMs),
  });

  it("returns the user for a valid, recently used session without writing", async () => {
    tokenIs({ sub: USER_ID, sid: SID });
    recordIs(record(MINUTE));

    await expect(getVerifiedUser()).resolves.toEqual({ userId: USER_ID });
    expect(model.findByTokenHash).toHaveBeenCalledWith(sha256(SID));
    expect(model.updateOne).not.toHaveBeenCalled();
    expect(model.deleteOne).not.toHaveBeenCalled();
  });

  it("passes the request cookies and the secret to getToken", async () => {
    tokenIs(null);
    await getVerifiedUser();
    expect(getToken).toHaveBeenCalledWith({
      req: expect.objectContaining({ cookies: { "next-auth.session-token": "jwt" } }),
      secret: "test-secret",
    });
  });

  it.each([
    ["no token", null],
    ["a token without sub", { sid: SID }],
    ["a token without sid", { sub: USER_ID }],
  ])("returns null for %s", async (_label, token) => {
    tokenIs(token);
    await expect(getVerifiedUser()).resolves.toBeNull();
    expect(model.findByTokenHash).not.toHaveBeenCalled();
  });

  it("returns null when the session record is gone (revoked or expired)", async () => {
    tokenIs({ sub: USER_ID, sid: SID });
    recordIs(null);
    await expect(getVerifiedUser()).resolves.toBeNull();
  });

  it("returns null when the record belongs to another user", async () => {
    tokenIs({ sub: USER_ID, sid: SID });
    recordIs(record(MINUTE, "ffffffffffffffffffffffff"));
    await expect(getVerifiedUser()).resolves.toBeNull();
  });

  it("ends a session idle for more than 7 days", async () => {
    tokenIs({ sub: USER_ID, sid: SID });
    recordIs(record(7 * DAY + 1));

    await expect(getVerifiedUser()).resolves.toBeNull();
    expect(model.deleteOne).toHaveBeenCalledWith({ _id: "session-1", userId: USER_ID });
  });

  it("refreshes lastSeenAt after more than 15 minutes", async () => {
    tokenIs({ sub: USER_ID, sid: SID });
    recordIs(record(15 * MINUTE + 1));

    await expect(getVerifiedUser()).resolves.toEqual({ userId: USER_ID });
    expect(model.updateOne).toHaveBeenCalledWith(
      { _id: "session-1", userId: USER_ID },
      { $set: { lastSeenAt: NOW } },
    );
  });

  it("falls back to createdAt when lastSeenAt is missing", async () => {
    tokenIs({ sub: USER_ID, sid: SID });
    recordIs(record(undefined)); // created 2 days ago

    await expect(getVerifiedUser()).resolves.toEqual({ userId: USER_ID });
    expect(model.updateOne).toHaveBeenCalled();
  });

  it("requireUser returns the verified user", async () => {
    tokenIs({ sub: USER_ID, sid: SID });
    recordIs(record(MINUTE));
    await expect(requireUser()).resolves.toEqual({ userId: USER_ID });
    expect(redirect).not.toHaveBeenCalled();
  });

  it("requireUser redirects to /sign-in when not signed in", async () => {
    tokenIs(null);
    await expect(requireUser()).rejects.toThrow("NEXT_REDIRECT");
    expect(redirect).toHaveBeenCalledWith("/sign-in");
  });
});

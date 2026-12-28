import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Session } from "@/lib/db/models/session";
import {
  createSession,
  deleteAllSessions,
  deleteSession,
  isSessionActive,
} from "./session-store";

vi.mock("@/lib/db/connect", () => ({ connectToDatabase: vi.fn() }));
vi.mock("@/lib/db/models/session", () => ({
  Session: {
    create: vi.fn(),
    exists: vi.fn(),
    deleteOne: vi.fn(),
    deleteMany: vi.fn(),
  },
}));

const USER_ID = "665f00000000000000000001";
const sha256 = (value: string) =>
  createHash("sha256").update(value).digest("hex");

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ now: new Date("2026-12-01T10:00:00Z"), toFake: ["Date"] });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("createSession", () => {
  it("stores only a hash of the ID, with a 30-day limit", async () => {
    const sid = await createSession(USER_ID);
    expect(Session.create).toHaveBeenCalledExactlyOnceWith({
      userId: USER_ID,
      tokenHash: sha256(sid),
      expiresAt: new Date("2026-12-31T10:00:00Z"),
    });
  });

  it("returns a different ID each time", async () => {
    expect(await createSession(USER_ID)).not.toBe(await createSession(USER_ID));
  });
});

describe("isSessionActive", () => {
  it("looks for this user's unexpired session", async () => {
    vi.mocked(Session.exists).mockResolvedValue({ _id: "x" } as never);
    expect(await isSessionActive(USER_ID, "sid")).toBe(true);
    expect(Session.exists).toHaveBeenCalledWith({
      userId: USER_ID,
      tokenHash: sha256("sid"),
      expiresAt: { $gt: new Date("2026-12-01T10:00:00Z") },
    });
  });

  it("is false when no session matches", async () => {
    vi.mocked(Session.exists).mockResolvedValue(null);
    expect(await isSessionActive(USER_ID, "sid")).toBe(false);
  });

  it.each([
    [undefined, "sid"],
    [USER_ID, undefined],
    [USER_ID, { $ne: null }],
  ])("is false without a query for user %s and session %s", async (user, sid) => {
    expect(await isSessionActive(user, sid)).toBe(false);
    expect(Session.exists).not.toHaveBeenCalled();
  });
});

describe("deleteSession", () => {
  it("deletes the session by its hash", async () => {
    await deleteSession("sid");
    expect(Session.deleteOne).toHaveBeenCalledExactlyOnceWith({
      tokenHash: sha256("sid"),
    });
  });

  it("does nothing without a session ID", async () => {
    await deleteSession(undefined);
    expect(Session.deleteOne).not.toHaveBeenCalled();
  });
});

describe("deleteAllSessions", () => {
  it("deletes only that user's sessions", async () => {
    await deleteAllSessions(USER_ID);
    expect(Session.deleteMany).toHaveBeenCalledExactlyOnceWith({
      userId: USER_ID,
    });
  });
});

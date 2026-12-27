import mongoose from "mongoose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RateLimit } from "@/lib/db/models/rate-limit";
import {
  allowLogin,
  allowSignUp,
  clearLoginAttempt,
  getClientIp,
} from "./rate-limit";

vi.mock("@/lib/db/connect", () => ({ connectToDatabase: vi.fn() }));
vi.mock("@/lib/db/models/rate-limit", () => ({
  RateLimit: {
    init: vi.fn(),
    findOneAndUpdate: vi.fn(),
    deleteOne: vi.fn(),
    updateOne: vi.fn(),
  },
}));

const HEADER = "x-forwarded-for";
const EMAIL = "ada@example.com";
const IP = "203.0.113.7";
const NOW = new Date("2026-12-01T10:00:00Z");

/** Each count is the database's total after one attempt, in call order. */
function mockCounts(...results: (number | Error)[]) {
  for (const result of results) {
    vi.mocked(RateLimit.findOneAndUpdate).mockReturnValueOnce({
      lean: async () => {
        if (result instanceof Error) throw result;
        return { count: result };
      },
    } as never);
  }
}

const counted = () => vi.mocked(RateLimit.findOneAndUpdate).mock.calls;
const countedKey = (call: number) =>
  (counted()[call][0] as unknown as { key: string }).key;

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("getClientIp", () => {
  it("ignores the header when no trusted header is configured", () => {
    vi.stubEnv("TRUSTED_IP_HEADER", undefined);
    expect(getClientIp(new Headers({ [HEADER]: "203.0.113.7" }))).toBeNull();
  });

  it("returns null when the trusted header is missing", () => {
    vi.stubEnv("TRUSTED_IP_HEADER", HEADER);
    expect(getClientIp(new Headers())).toBeNull();
  });

  it.each(["203.0.113.7", "2001:db8::1"])("reads a single address: %s", (ip) => {
    vi.stubEnv("TRUSTED_IP_HEADER", HEADER);
    expect(getClientIp(new Headers({ [HEADER]: ip }))).toBe(ip);
  });

  it("uses only the last address, since visitors can send the others", () => {
    vi.stubEnv("TRUSTED_IP_HEADER", HEADER);
    const headers = new Headers({ [HEADER]: "198.51.100.1, 203.0.113.7" });
    expect(getClientIp(headers)).toBe("203.0.113.7");
  });

  it("rejects a last entry that is not an IP address", () => {
    vi.stubEnv("TRUSTED_IP_HEADER", HEADER);
    const headers = new Headers({ [HEADER]: "203.0.113.7, unknown" });
    expect(getClientIp(headers)).toBeNull();
  });
});

describe("allowLogin", () => {
  it.each([
    [5, true],
    [6, false],
  ])("for attempt %i on an email returns %s", async (count, allowed) => {
    mockCounts(count);
    expect(await allowLogin(EMAIL, null)).toBe(allowed);
    expect(counted()).toHaveLength(1);
  });

  it("allows attempt 20 from an IP address and counts the email too", async () => {
    mockCounts(20, 1);
    expect(await allowLogin(EMAIL, IP)).toBe(true);
    expect(counted()).toHaveLength(2);
  });

  it("refuses attempt 21 from an IP address without counting the email", async () => {
    mockCounts(21);
    expect(await allowLogin(EMAIL, IP)).toBe(false);
    expect(counted()).toHaveLength(1);
  });

  it("stores hashed keys, not the email or IP address", async () => {
    mockCounts(1, 1);
    await allowLogin(EMAIL, IP);
    expect(countedKey(0)).toMatch(/^[0-9a-f]{64}$/);
    expect(countedKey(1)).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(counted())).not.toContain(EMAIL);
    expect(JSON.stringify(counted())).not.toContain(IP);
  });
});

describe("allowSignUp", () => {
  it.each([
    [10, true],
    [11, false],
  ])("for sign-up %i from an IP address returns %s", async (count, allowed) => {
    mockCounts(count);
    expect(await allowSignUp(IP)).toBe(allowed);
  });

  it("allows sign-up without counting when the IP address is unknown", async () => {
    expect(await allowSignUp(null)).toBe(true);
    expect(counted()).toHaveLength(0);
  });

  it("counts sign-ups separately from logins", async () => {
    mockCounts(1, 1, 1);
    await allowSignUp(IP);
    await allowLogin(EMAIL, IP);
    expect(countedKey(0)).not.toBe(countedKey(1));
  });
});

describe("counting an attempt", () => {
  it.each([
    ["15 minutes for logins", () => allowLogin(EMAIL, null), "10:15"],
    ["an hour for sign-ups", () => allowSignUp(IP), "11:00"],
  ])("uses a window of %s, which later attempts do not extend", async (_, attempt, end) => {
    mockCounts(1);
    await attempt();
    const isCurrent = { $gt: ["$expiresAt", NOW] };
    expect(counted()[0][1]).toEqual([
      {
        $set: {
          count: { $cond: [isCurrent, { $add: ["$count", 1] }, 1] },
          expiresAt: {
            $cond: [
              isCurrent,
              "$expiresAt",
              new Date(`2026-12-01T${end}:00Z`),
            ],
          },
        },
      },
    ]);
  });

  it("counts again when two first attempts collide", async () => {
    mockCounts(
      new mongoose.mongo.MongoServerError({ message: "duplicate", code: 11000 }),
      2,
    );
    expect(await allowLogin(EMAIL, null)).toBe(true);
    expect(countedKey(1)).toBe(countedKey(0));
  });

  it("throws other database errors without retrying", async () => {
    const failure = new Error("database down");
    mockCounts(failure);
    await expect(allowLogin(EMAIL, null)).rejects.toBe(failure);
    expect(counted()).toHaveLength(1);
  });
});

describe("clearLoginAttempt", () => {
  it("clears the email's count but takes back only one IP attempt", async () => {
    mockCounts(1, 1);
    await allowLogin(EMAIL, IP);
    await clearLoginAttempt(EMAIL, IP);
    expect(RateLimit.deleteOne).toHaveBeenCalledExactlyOnceWith({
      key: countedKey(1),
    });
    expect(RateLimit.updateOne).toHaveBeenCalledExactlyOnceWith(
      { key: countedKey(0), count: { $gt: 0 } },
      { $inc: { count: -1 } },
    );
  });

  it("clears only the email when the IP address is unknown", async () => {
    await clearLoginAttempt(EMAIL, null);
    expect(RateLimit.deleteOne).toHaveBeenCalledOnce();
    expect(RateLimit.updateOne).not.toHaveBeenCalled();
  });
});

import { createHash } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { connectDB } from "@/lib/db/connect";
import { RateLimitModel } from "@/lib/db/models";

import { clear, hit, isLimited, LIMITS, rateLimitKeys } from "./rate-limit";

vi.mock("@/lib/db/connect", () => ({ connectDB: vi.fn() }));
vi.mock("@/lib/db/models", () => ({
  RateLimitModel: {
    findOne: vi.fn(),
    updateOne: vi.fn(),
    findOneAndUpdate: vi.fn(),
    deleteOne: vi.fn(),
  },
}));

const NOW = new Date("2026-06-01T12:00:00.000Z");
const KEY = "signin:email-ip:user@example.com|203.0.113.7";
const KEY_HASH = createHash("sha256").update(KEY).digest("hex");
const LIMIT = { limit: 3, windowMs: 60_000 };

const model = vi.mocked(RateLimitModel);

function findOneReturns(entry: unknown) {
  model.findOne.mockReturnValue({ lean: vi.fn().mockResolvedValue(entry) } as never);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("isLimited", () => {
  it("looks the key up by its sha256 hash, never the raw key", async () => {
    findOneReturns(null);
    await isLimited(KEY, LIMIT);
    expect(connectDB).toHaveBeenCalled();
    expect(model.findOne).toHaveBeenCalledWith({ keyHash: KEY_HASH });
    expect(JSON.stringify(model.findOne.mock.calls)).not.toContain("user@example.com");
  });

  it("is false when there's no entry", async () => {
    findOneReturns(null);
    await expect(isLimited(KEY, LIMIT)).resolves.toBe(false);
  });

  it("is false under the limit", async () => {
    findOneReturns({ count: 2, expiresAt: new Date(NOW.getTime() + 1000) });
    await expect(isLimited(KEY, LIMIT)).resolves.toBe(false);
  });

  it("is true at the limit", async () => {
    findOneReturns({ count: 3, expiresAt: new Date(NOW.getTime() + 1000) });
    await expect(isLimited(KEY, LIMIT)).resolves.toBe(true);
  });

  it("is false once the window has ended, even over the limit", async () => {
    findOneReturns({ count: 10, expiresAt: new Date(NOW.getTime() - 1) });
    await expect(isLimited(KEY, LIMIT)).resolves.toBe(false);
  });

  it("is false at the exact moment the window ends", async () => {
    findOneReturns({ count: 10, expiresAt: NOW });
    await expect(isLimited(KEY, LIMIT)).resolves.toBe(false);
  });
});

describe("hit", () => {
  const freshWindow = new Date(NOW.getTime() + LIMIT.windowMs);

  it("restarts an ended window, then increments with an upsert", async () => {
    model.findOneAndUpdate.mockResolvedValue({ count: 1 } as never);
    await hit(KEY, LIMIT);

    expect(model.updateOne).toHaveBeenCalledWith(
      { keyHash: KEY_HASH, expiresAt: { $lte: NOW } },
      { $set: { count: 0, expiresAt: freshWindow } },
    );
    expect(model.findOneAndUpdate).toHaveBeenCalledWith(
      { keyHash: KEY_HASH },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt: freshWindow } },
      { upsert: true, returnDocument: "after", lean: true },
    );
    expect(model.updateOne.mock.invocationCallOrder[0]).toBeLessThan(
      model.findOneAndUpdate.mock.invocationCallOrder[0],
    );
  });

  it("returns false up to the limit and true once over it", async () => {
    model.findOneAndUpdate.mockResolvedValueOnce({ count: 3 } as never);
    await expect(hit(KEY, LIMIT)).resolves.toBe(false);
    model.findOneAndUpdate.mockResolvedValueOnce({ count: 4 } as never);
    await expect(hit(KEY, LIMIT)).resolves.toBe(true);
  });

  it("treats a missing result as zero", async () => {
    model.findOneAndUpdate.mockResolvedValue(null as never);
    await expect(hit(KEY, LIMIT)).resolves.toBe(false);
  });

  it("retries once when a concurrent upsert wins the insert", async () => {
    model.findOneAndUpdate
      .mockRejectedValueOnce(Object.assign(new Error("dup"), { code: 11000 }))
      .mockResolvedValueOnce({ count: 2 } as never);
    await expect(hit(KEY, LIMIT)).resolves.toBe(false);
    expect(model.findOneAndUpdate).toHaveBeenCalledTimes(2);
  });

  it("rethrows other errors", async () => {
    const error = Object.assign(new Error("network"), { code: 6 });
    model.findOneAndUpdate.mockRejectedValueOnce(error);
    await expect(hit(KEY, LIMIT)).rejects.toBe(error);
    expect(model.findOneAndUpdate).toHaveBeenCalledTimes(1);
  });
});

describe("clear", () => {
  it("deletes the entry by its hash", async () => {
    await clear(KEY);
    expect(connectDB).toHaveBeenCalled();
    expect(model.deleteOne).toHaveBeenCalledWith({ keyHash: KEY_HASH });
  });
});

describe("LIMITS", () => {
  it("matches docs/auth.md", () => {
    expect(LIMITS.signInPerEmailAndIp).toEqual({ limit: 5, windowMs: 15 * 60_000 });
    expect(LIMITS.signInPerIp).toEqual({ limit: 50, windowMs: 15 * 60_000 });
    expect(LIMITS.signUpPerIp).toEqual({ limit: 5, windowMs: 60 * 60_000 });
  });
});

describe("rateLimitKeys", () => {
  it("builds distinct, namespaced keys", () => {
    expect(rateLimitKeys.signInEmailIp("a@example.com", "1.2.3.4")).toBe(
      "signin:email-ip:a@example.com|1.2.3.4",
    );
    expect(rateLimitKeys.signInIp("1.2.3.4")).toBe("signin:ip:1.2.3.4");
    expect(rateLimitKeys.signUpIp("1.2.3.4")).toBe("signup:ip:1.2.3.4");
  });
});

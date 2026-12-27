import mongoose from "mongoose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const connect = vi.spyOn(mongoose, "connect");
vi.spyOn(mongoose, "set").mockReturnValue(mongoose);

/** A fresh copy of the module, as if the server had just started. */
async function loadConnect() {
  vi.resetModules();
  delete (globalThis as { mongooseCache?: unknown }).mongooseCache;
  return (await import("./connect")).connectToDatabase;
}

beforeEach(() => {
  connect.mockReset().mockResolvedValue(mongoose);
  vi.stubEnv("MONGODB_URI", "mongodb://database.invalid/test");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("connectToDatabase", () => {
  it("shares one connection between simultaneous and later calls", async () => {
    const connectToDatabase = await loadConnect();
    await Promise.all([connectToDatabase(), connectToDatabase()]);
    await connectToDatabase();
    expect(connect).toHaveBeenCalledOnce();
  });

  it("tries again after a failed connection", async () => {
    const connectToDatabase = await loadConnect();
    const failure = new Error("database down");
    connect.mockRejectedValueOnce(failure);
    await expect(connectToDatabase()).rejects.toBe(failure);
    await expect(connectToDatabase()).resolves.toBe(mongoose);
    expect(connect).toHaveBeenCalledTimes(2);
  });

  it("explains a missing MONGODB_URI without connecting", async () => {
    vi.stubEnv("MONGODB_URI", "");
    const connectToDatabase = await loadConnect();
    await expect(connectToDatabase()).rejects.toThrow("MONGODB_URI is not set");
    expect(connect).not.toHaveBeenCalled();
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

// env.ts caches parsed values in module scope, so each test loads a fresh copy.
async function loadEnv() {
  vi.resetModules();
  return import("./env");
}

const SECRET = "s".repeat(32);

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("MONGODB_URI", "mongodb://localhost:27017/test-db");
  vi.stubEnv("NEXTAUTH_SECRET", SECRET);
  vi.stubEnv("NEXTAUTH_URL", "http://localhost:3000");
});

describe("getDatabaseEnv", () => {
  it("parses a valid MongoDB URI", async () => {
    const { getDatabaseEnv } = await loadEnv();
    expect(getDatabaseEnv()).toEqual({
      NODE_ENV: "test",
      MONGODB_URI: "mongodb://localhost:27017/test-db",
    });
  });

  it("accepts mongodb+srv URIs", async () => {
    vi.stubEnv("MONGODB_URI", "mongodb+srv://cluster0.example.net/db");
    const { getDatabaseEnv } = await loadEnv();
    expect(getDatabaseEnv().MONGODB_URI).toBe("mongodb+srv://cluster0.example.net/db");
  });

  it("rejects a non-MongoDB URL, naming the variable but not its value", async () => {
    vi.stubEnv("MONGODB_URI", "https://user:topsecret@example.com");
    const { getDatabaseEnv } = await loadEnv();
    expect(getDatabaseEnv).toThrow(/MONGODB_URI/);
    expect(getDatabaseEnv).not.toThrow(/topsecret/);
  });

  it("doesn't need the auth variables", async () => {
    vi.stubEnv("NEXTAUTH_SECRET", undefined);
    vi.stubEnv("NEXTAUTH_URL", undefined);
    const { getDatabaseEnv } = await loadEnv();
    expect(() => getDatabaseEnv()).not.toThrow();
  });
});

describe("getAuthEnv", () => {
  it("parses valid auth settings", async () => {
    const { getAuthEnv } = await loadEnv();
    expect(getAuthEnv()).toEqual({
      NODE_ENV: "test",
      NEXTAUTH_SECRET: SECRET,
      NEXTAUTH_URL: "http://localhost:3000",
    });
  });

  it("rejects a secret shorter than 32 characters without printing it", async () => {
    vi.stubEnv("NEXTAUTH_SECRET", "short-secret-value");
    const { getAuthEnv } = await loadEnv();
    expect(getAuthEnv).toThrow(/NEXTAUTH_SECRET: must be at least 32 characters/);
    expect(getAuthEnv).not.toThrow(/short-secret-value/);
  });

  it("rejects a missing secret", async () => {
    vi.stubEnv("NEXTAUTH_SECRET", undefined);
    const { getAuthEnv } = await loadEnv();
    expect(getAuthEnv).toThrow(/NEXTAUTH_SECRET/);
  });

  it("rejects a non-http NEXTAUTH_URL", async () => {
    vi.stubEnv("NEXTAUTH_URL", "ftp://example.com");
    const { getAuthEnv } = await loadEnv();
    expect(getAuthEnv).toThrow(/NEXTAUTH_URL/);
  });

  it("requires https in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const { getAuthEnv } = await loadEnv();
    expect(getAuthEnv).toThrow(/NEXTAUTH_URL: must use https:\/\/ in production/);
  });

  it("accepts https in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXTAUTH_URL", "https://expenses.example.com");
    const { getAuthEnv } = await loadEnv();
    expect(getAuthEnv().NEXTAUTH_URL).toBe("https://expenses.example.com");
  });

  it("parses once and caches the result", async () => {
    const { getAuthEnv } = await loadEnv();
    const first = getAuthEnv();
    vi.stubEnv("NEXTAUTH_SECRET", "x");
    expect(getAuthEnv()).toBe(first);
  });
});

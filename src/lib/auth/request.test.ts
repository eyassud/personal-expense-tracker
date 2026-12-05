import { describe, expect, it } from "vitest";

import { getClientIp, getUserAgent } from "./request";

describe("getClientIp", () => {
  it("uses the first x-forwarded-for entry", () => {
    expect(getClientIp({ "x-forwarded-for": " 203.0.113.7 , 10.0.0.1" })).toBe("203.0.113.7");
  });

  it("falls back to x-real-ip", () => {
    expect(getClientIp({ "x-real-ip": " 198.51.100.2 " })).toBe("198.51.100.2");
  });

  it("prefers x-forwarded-for over x-real-ip", () => {
    expect(getClientIp({ "x-forwarded-for": "203.0.113.7", "x-real-ip": "198.51.100.2" })).toBe(
      "203.0.113.7",
    );
  });

  it('returns "local" when no header is present', () => {
    expect(getClientIp({})).toBe("local");
  });

  it('returns "local" for an empty x-forwarded-for', () => {
    expect(getClientIp({ "x-forwarded-for": " , 10.0.0.1" })).toBe("local");
  });

  it('returns "local" for a value longer than 64 characters', () => {
    expect(getClientIp({ "x-forwarded-for": "a".repeat(65) })).toBe("local");
    expect(getClientIp({ "x-forwarded-for": "a".repeat(64) })).toBe("a".repeat(64));
  });

  it("uses the first item of an array header", () => {
    expect(getClientIp({ "x-forwarded-for": ["203.0.113.7", "10.0.0.1"] })).toBe("203.0.113.7");
  });

  it("reads a Headers object", () => {
    expect(getClientIp(new Headers({ "X-Forwarded-For": "203.0.113.7" }))).toBe("203.0.113.7");
  });
});

describe("getUserAgent", () => {
  it("returns the user agent", () => {
    expect(getUserAgent({ "user-agent": "Mozilla/5.0" })).toBe("Mozilla/5.0");
  });

  it("cuts it to 512 characters", () => {
    expect(getUserAgent({ "user-agent": "a".repeat(600) })).toHaveLength(512);
  });

  it("returns undefined when missing or empty", () => {
    expect(getUserAgent({})).toBeUndefined();
    expect(getUserAgent({ "user-agent": "" })).toBeUndefined();
  });

  it("reads a Headers object", () => {
    expect(getUserAgent(new Headers({ "User-Agent": "curl/8" }))).toBe("curl/8");
  });
});

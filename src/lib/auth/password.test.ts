import { hash } from "@node-rs/argon2";
import { describe, expect, it } from "vitest";

import { hashPassword, needsRehash, verifyAgainstDummy, verifyPassword } from "./password";

const PASSWORD = "correct horse battery staple";

describe("hashPassword / verifyPassword", () => {
  it("produces an Argon2id hash that verifies", async () => {
    const passwordHash = await hashPassword(PASSWORD);
    expect(passwordHash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(passwordHash).not.toContain(PASSWORD);
    await expect(verifyPassword(passwordHash, PASSWORD)).resolves.toBe(true);
  });

  it("salts every hash", async () => {
    expect(await hashPassword(PASSWORD)).not.toBe(await hashPassword(PASSWORD));
  });

  it("returns false for a wrong password", async () => {
    const passwordHash = await hashPassword(PASSWORD);
    await expect(verifyPassword(passwordHash, "wrong password")).resolves.toBe(false);
  });

  it("returns false instead of throwing for an unreadable hash", async () => {
    await expect(verifyPassword("not-a-hash", PASSWORD)).resolves.toBe(false);
    await expect(verifyPassword("", PASSWORD)).resolves.toBe(false);
  });
});

describe("needsRehash", () => {
  it("is false for a hash with the current parameters", async () => {
    expect(needsRehash(await hashPassword(PASSWORD))).toBe(false);
  });

  it("is true for weaker parameters", async () => {
    const weaker = await hash(PASSWORD, { memoryCost: 8192, timeCost: 1, parallelism: 1 });
    expect(needsRehash(weaker)).toBe(true);
  });

  it("is true for an unreadable hash", () => {
    expect(needsRehash("$2b$10$notargon")).toBe(true);
    expect(needsRehash("garbage")).toBe(true);
  });
});

describe("verifyAgainstDummy", () => {
  it("always resolves to false", async () => {
    await expect(verifyAgainstDummy(PASSWORD)).resolves.toBe(false);
    await expect(verifyAgainstDummy("")).resolves.toBe(false);
  });
});

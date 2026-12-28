import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password";

const PASSWORD = "not-a-real-password";

describe("hashPassword", () => {
  it("uses Argon2id with OWASP's minimum cost", async () => {
    expect(await hashPassword(PASSWORD)).toMatch(
      /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/,
    );
  });

  it("salts each hash", async () => {
    expect(await hashPassword(PASSWORD)).not.toBe(await hashPassword(PASSWORD));
  });
});

describe("verifyPassword", () => {
  it("accepts only the right password", async () => {
    const hash = await hashPassword(PASSWORD);
    expect(await verifyPassword(hash, PASSWORD)).toBe(true);
    expect(await verifyPassword(hash, `${PASSWORD} `)).toBe(false);
  });

  // "unused" is the password behind the stand-in hash, so it does match there.
  it.each([PASSWORD, "unused"])(
    "rejects %s when there is no account",
    async (password) => {
      expect(await verifyPassword(undefined, password)).toBe(false);
    },
  );
});

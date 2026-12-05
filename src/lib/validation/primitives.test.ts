import { describe, expect, it } from "vitest";

import { messages } from "./messages";
import { currentPassword, email, newPassword, objectId, personName, timezone } from "./primitives";

function firstError(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  return result.error?.issues[0]?.message;
}

describe("objectId", () => {
  it("accepts a 24-character hex id in either case", () => {
    expect(objectId.safeParse("64b7f0c2a1b2c3d4e5f60718").success).toBe(true);
    expect(objectId.safeParse("64B7F0C2A1B2C3D4E5F60718").success).toBe(true);
  });

  it.each(["", "64b7f0c2a1b2c3d4e5f6071", "64b7f0c2a1b2c3d4e5f607189", "zzzzzzzzzzzzzzzzzzzzzzzz"])(
    "rejects %j",
    (value) => {
      expect(objectId.safeParse(value).success).toBe(false);
    },
  );
});

describe("email", () => {
  it("trims and lowercases", () => {
    expect(email.parse("  User@Example.COM ")).toBe("user@example.com");
  });

  it("asks for an email when empty or whitespace", () => {
    expect(firstError(email.safeParse(""))).toBe(messages.email.required);
    expect(firstError(email.safeParse("   "))).toBe(messages.email.required);
  });

  it("asks for an email when missing or not a string", () => {
    expect(firstError(email.safeParse(undefined))).toBe(messages.email.required);
    expect(firstError(email.safeParse(42))).toBe(messages.email.required);
  });

  it("rejects malformed addresses with a friendly message", () => {
    for (const value of ["user", "user@", "@example.com", "user@@example.com", "us er@example.com"]) {
      expect(firstError(email.safeParse(value))).toBe(messages.email.invalid);
    }
  });

  it("rejects addresses longer than 254 characters", () => {
    const tooLong = `${"a".repeat(64)}@${"b".repeat(186)}.com`; // 255 characters
    expect(tooLong).toHaveLength(255);
    expect(firstError(email.safeParse(tooLong))).toBe(messages.email.tooLong);
  });
});

describe("newPassword", () => {
  it("accepts 12 to 128 characters", () => {
    expect(newPassword.safeParse("a".repeat(12)).success).toBe(true);
    expect(newPassword.safeParse("a".repeat(128)).success).toBe(true);
  });

  it("asks for a password when empty", () => {
    expect(firstError(newPassword.safeParse(""))).toBe(messages.password.required);
    expect(firstError(newPassword.safeParse(undefined))).toBe(messages.password.required);
  });

  it("rejects fewer than 12 characters", () => {
    expect(firstError(newPassword.safeParse("a".repeat(11)))).toBe(messages.password.tooShort);
  });

  it("rejects more than 128 characters", () => {
    expect(firstError(newPassword.safeParse("a".repeat(129)))).toBe(messages.password.tooLong);
  });

  it("never trims: surrounding spaces are part of the password", () => {
    expect(newPassword.parse("  correct horse  ")).toBe("  correct horse  ");
  });
});

describe("currentPassword", () => {
  it("accepts a short existing password", () => {
    expect(currentPassword.safeParse("x").success).toBe(true);
  });

  it("asks for a password when empty", () => {
    expect(firstError(currentPassword.safeParse(""))).toBe(messages.password.required);
  });

  it("caps the length at 128 characters", () => {
    expect(currentPassword.safeParse("a".repeat(128)).success).toBe(true);
    expect(firstError(currentPassword.safeParse("a".repeat(129)))).toBe(messages.password.tooLong);
  });

  it("never trims", () => {
    expect(currentPassword.parse(" secret ")).toBe(" secret ");
  });
});

describe("personName", () => {
  it("trims", () => {
    expect(personName.parse("  Ada Lovelace ")).toBe("Ada Lovelace");
  });

  it("asks for a name when empty or whitespace", () => {
    expect(firstError(personName.safeParse(""))).toBe(messages.name.required);
    expect(firstError(personName.safeParse("   "))).toBe(messages.name.required);
    expect(firstError(personName.safeParse(undefined))).toBe(messages.name.required);
  });

  it("accepts 100 characters and rejects 101", () => {
    expect(personName.safeParse("a".repeat(100)).success).toBe(true);
    expect(firstError(personName.safeParse("a".repeat(101)))).toBe(messages.name.tooLong);
  });
});

describe("timezone", () => {
  it("accepts an IANA time zone", () => {
    expect(timezone.parse("Europe/Berlin")).toBe("Europe/Berlin");
  });

  it("defaults a missing or blank value to UTC", () => {
    expect(timezone.parse(undefined)).toBe("UTC");
    expect(timezone.parse("")).toBe("UTC");
    expect(timezone.parse("   ")).toBe("UTC");
  });

  it("rejects an unknown time zone with a friendly message", () => {
    expect(firstError(timezone.safeParse("Mars/Olympus_Mons"))).toBe(messages.timezone.invalid);
  });

  it("rejects values over 100 characters", () => {
    expect(timezone.safeParse("a".repeat(101)).success).toBe(false);
  });
});

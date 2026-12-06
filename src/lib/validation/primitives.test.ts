import { describe, expect, it } from "vitest";

import { messages } from "./messages";
import {
  currentPassword,
  dateOnly,
  email,
  MAX_AMOUNT_CENTS,
  money,
  newPassword,
  objectId,
  optionalText,
  personName,
  timezone,
} from "./primitives";

function errors(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  return result.error?.issues.map((issue) => issue.message) ?? [];
}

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

describe("money", () => {
  it.each([
    ["12", 1200],
    ["12.3", 1230],
    ["12.34", 1234],
    ["0.01", 1],
    ["007.50", 750],
  ])("turns %j into %d cents", (value, cents) => {
    expect(money.parse(value)).toBe(cents);
  });

  it("trims surrounding whitespace", () => {
    expect(money.parse(" 12.34 ")).toBe(1234);
  });

  it("accepts the maximum amount", () => {
    expect(money.parse("1000000000.00")).toBe(MAX_AMOUNT_CENTS);
    expect(MAX_AMOUNT_CENTS).toBe(100_000_000_000);
  });

  it.each([
    ["0.29", 29],
    ["1.15", 115],
    ["19.99", 1999],
    ["4.35", 435],
  ])("parses %j exactly, without floating-point drift", (value, cents) => {
    const result = money.parse(value);
    expect(result).toBe(cents);
    expect(Number.isInteger(result)).toBe(true);
  });

  it.each(["", "   ", undefined, null])("asks only for an amount when given %j", (value) => {
    expect(errors(money.safeParse(value))).toEqual([messages.amount.required]);
  });

  it.each(["abc", "12.345", "12.", ".5", "-1", "1e3", "1,000", "12345678901"])(
    "rejects %j with only the format message",
    (value) => {
      expect(errors(money.safeParse(value))).toEqual([messages.amount.invalid]);
    },
  );

  it.each(["0", "0.00", "0.0"])("rejects %j as too small", (value) => {
    expect(errors(money.safeParse(value))).toEqual([messages.amount.tooSmall]);
  });

  it.each(["1000000000.01", "9999999999.99"])("rejects %j as too large", (value) => {
    expect(errors(money.safeParse(value))).toEqual([messages.amount.tooLarge]);
  });

  it("rejects a number: amounts travel as decimal strings", () => {
    expect(money.safeParse(12).success).toBe(false);
  });
});

describe("dateOnly", () => {
  it("keeps a valid calendar day as the same string", () => {
    expect(dateOnly.parse("2026-12-06")).toBe("2026-12-06");
  });

  it("trims surrounding whitespace", () => {
    expect(dateOnly.parse(" 2026-12-06 ")).toBe("2026-12-06");
  });

  it("accepts a leap day in a leap year", () => {
    expect(dateOnly.parse("2024-02-29")).toBe("2024-02-29");
  });

  it.each(["", "   ", undefined])("asks only for a date when given %j", (value) => {
    expect(errors(dateOnly.safeParse(value))).toEqual([messages.date.required]);
  });

  it.each(["2026-1-5", "06/12/2026", "2026-12-06T00:00", "20261206"])(
    "rejects the format %j with a single message",
    (value) => {
      expect(errors(dateOnly.safeParse(value))).toEqual([messages.date.invalid]);
    },
  );

  it.each(["2023-02-29", "2026-04-31", "2026-13-01", "2026-00-10", "2026-12-00", "0099-01-01"])(
    "rejects the impossible day %j",
    (value) => {
      expect(errors(dateOnly.safeParse(value))).toEqual([messages.date.invalid]);
    },
  );
});

describe("optionalText", () => {
  const notes = optionalText(5, "Too long.");

  it.each([undefined, "", "   "])("turns %j into undefined", (value) => {
    expect(notes.parse(value)).toBeUndefined();
  });

  it("trims the text", () => {
    expect(notes.parse(" ab ")).toBe("ab");
  });

  it("accepts exactly the maximum length, measured after trimming", () => {
    expect(notes.parse("abcde")).toBe("abcde");
    expect(notes.parse("  abcde  ")).toBe("abcde");
  });

  it("rejects one character over the maximum with the given message", () => {
    expect(errors(notes.safeParse("abcdef"))).toEqual(["Too long."]);
  });
});

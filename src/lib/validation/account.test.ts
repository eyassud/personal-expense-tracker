import { describe, expect, it } from "vitest";

import {
  changePasswordSchema,
  deleteAccountSchema,
  signInSchema,
  signUpSchema,
} from "./account";

const validSignUp = {
  name: " Ada ",
  email: "Ada@Example.com",
  password: "a long enough password",
  timezone: "Europe/London",
};

describe("signUpSchema", () => {
  it("accepts valid input and normalizes it", () => {
    expect(signUpSchema.parse(validSignUp)).toEqual({
      name: "Ada",
      email: "ada@example.com",
      password: "a long enough password",
      timezone: "Europe/London",
    });
  });

  it("defaults the time zone to UTC", () => {
    expect(signUpSchema.parse({ ...validSignUp, timezone: undefined }).timezone).toBe("UTC");
  });

  it("rejects unknown keys such as an injected userId", () => {
    const result = signUpSchema.safeParse({ ...validSignUp, userId: "64b7f0c2a1b2c3d4e5f60718" });
    expect(result.success).toBe(false);
  });

  it("reports every invalid field", () => {
    const result = signUpSchema.safeParse({ name: "", email: "nope", password: "short" });
    expect(result.success).toBe(false);
    const paths = result.error!.issues.map((issue) => issue.path[0]);
    expect(paths).toEqual(expect.arrayContaining(["name", "email", "password"]));
  });
});

describe("signInSchema", () => {
  it("accepts an email and any non-empty password", () => {
    expect(signInSchema.parse({ email: "a@example.com", password: "x" })).toEqual({
      email: "a@example.com",
      password: "x",
    });
  });

  it("rejects extra fields", () => {
    expect(
      signInSchema.safeParse({ email: "a@example.com", password: "x", csrfToken: "t" }).success,
    ).toBe(false);
  });
});

describe("changePasswordSchema", () => {
  it("requires the new password to meet the new-password rules", () => {
    expect(
      changePasswordSchema.safeParse({ currentPassword: "old", newPassword: "short" }).success,
    ).toBe(false);
    expect(
      changePasswordSchema.safeParse({ currentPassword: "old", newPassword: "a".repeat(12) }).success,
    ).toBe(true);
  });

  it("rejects extra fields", () => {
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "old",
        newPassword: "a".repeat(12),
        userId: "x",
      }).success,
    ).toBe(false);
  });
});

describe("deleteAccountSchema", () => {
  it("normalizes the confirmation email", () => {
    expect(
      deleteAccountSchema.parse({ confirmEmail: " A@Example.com ", currentPassword: "pw" }),
    ).toEqual({ confirmEmail: "a@example.com", currentPassword: "pw" });
  });

  it("requires both fields", () => {
    expect(deleteAccountSchema.safeParse({ confirmEmail: "a@example.com" }).success).toBe(false);
    expect(deleteAccountSchema.safeParse({ currentPassword: "pw" }).success).toBe(false);
  });
});

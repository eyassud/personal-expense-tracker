import mongoose from "mongoose";
import { describe, expect, it } from "vitest";
import { User } from "@/lib/db/models/user";
import { loginSchema, signUpSchema } from "./auth";

const SIGN_UP = {
  name: "Ada",
  email: "ada@example.com",
  password: "not-a-real-password",
};

const messages = (input: object) =>
  signUpSchema
    .safeParse({ ...SIGN_UP, ...input })
    .error?.issues.map(({ message }) => message) ?? [];

const emailOfLength = (length: number) =>
  "a".repeat(length - "@example.com".length) + "@example.com";

describe("signUpSchema", () => {
  it.each([
    [14, ["Use at least 15 characters."]],
    [15, []],
    [128, []],
    [129, ["Use 128 characters or fewer."]],
  ])("checks a password of %i characters", (length, expected) => {
    expect(messages({ password: "p".repeat(length) })).toEqual(expected);
  });

  it("keeps spaces in the password", () => {
    const password = "  spaces around it  ";
    expect(signUpSchema.parse({ ...SIGN_UP, password }).password).toBe(password);
  });

  it("trims the name and email, and lowercases the email", () => {
    const input = { ...SIGN_UP, name: " Ada ", email: " Ada@Example.COM " };
    expect(signUpSchema.parse(input)).toEqual(SIGN_UP);
  });

  it.each([
    ["", "Enter your email address."],
    ["   ", "Enter your email address."],
    [undefined, "Enter your email address."],
    ["ada", "Enter a valid email address."],
    [emailOfLength(255), "Use 254 characters or fewer."],
  ])("explains what is wrong with the email %j", (email, message) => {
    expect(messages({ email })).toEqual([message]);
  });

  it.each([
    ["   ", "Enter your name."],
    ["n".repeat(101), "Use 100 characters or fewer."],
  ])("explains what is wrong with the name %j", (name, message) => {
    expect(messages({ name })).toEqual([message]);
  });

  it("removes fields the form does not have", () => {
    expect(signUpSchema.parse({ ...SIGN_UP, currency: "EUR" })).toEqual(SIGN_UP);
  });

  it("has the same length limits as the User model", async () => {
    const longest = { name: "n".repeat(100), email: emailOfLength(254) };
    const tooLong = { name: "n".repeat(101), email: emailOfLength(255) };
    const modelErrors = async (fields: object) => {
      const user = new User({ ...fields, passwordHash: "hash" });
      const error = await user.validate().catch((e: unknown) => e);
      if (error === undefined) return [];
      if (error instanceof mongoose.Error.ValidationError) {
        return Object.keys(error.errors).sort();
      }
      throw error;
    };

    expect(messages(longest)).toEqual([]);
    expect(await modelErrors(longest)).toEqual([]);
    expect(messages(tooLong)).toHaveLength(2);
    expect(await modelErrors(tooLong)).toEqual(["email", "name"]);
  });
});

describe("loginSchema", () => {
  it("does not apply the sign-up minimum to existing passwords", () => {
    const input = { email: "ada@example.com", password: "short" };
    expect(loginSchema.parse(input)).toEqual(input);
  });

  it.each([
    ["an empty", ""],
    ["an oversized", "p".repeat(129)],
  ])("rejects %s password", (_, password) => {
    const input = { email: "ada@example.com", password };
    expect(loginSchema.safeParse(input).success).toBe(false);
  });
});

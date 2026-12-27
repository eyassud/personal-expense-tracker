import { beforeEach, describe, expect, it, vi } from "vitest";
import { connectToDatabase } from "@/lib/db/connect";
import { User } from "@/lib/db/models/user";
import { TooManyAttempts, verifyCredentials } from "./credentials";
import { verifyPassword } from "./password";
import { allowLogin, clearLoginAttempt, getClientIp } from "./rate-limit";

// Plain Node cannot load next-auth, so use its real error classes directly.
vi.mock("next-auth", () => import("@auth/core/errors"));
vi.mock("@/lib/db/connect", () => ({ connectToDatabase: vi.fn() }));
vi.mock("@/lib/db/models/user", () => ({ User: { findOne: vi.fn() } }));
vi.mock("./password", () => ({ verifyPassword: vi.fn() }));
vi.mock("./rate-limit", () => ({
  allowLogin: vi.fn(),
  clearLoginAttempt: vi.fn(),
  getClientIp: vi.fn(),
}));

const EMAIL = "ada@example.com";
const PASSWORD = "not-a-real-password";
const IP = "203.0.113.7";
const HEADERS = new Headers();
const select = vi.fn();

const logIn = (input: unknown = { email: EMAIL, password: PASSWORD }) =>
  verifyCredentials(input, HEADERS);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getClientIp).mockReturnValue(IP);
  vi.mocked(allowLogin).mockResolvedValue(true);
  vi.mocked(verifyPassword).mockResolvedValue(true);
  vi.mocked(User.findOne).mockReturnValue({ select } as never);
  select.mockResolvedValue({
    id: "user-1",
    email: EMAIL,
    passwordHash: "stored-hash",
  });
});

describe("verifyCredentials", () => {
  it.each([
    ["nothing", null],
    ["a query object as the email", { email: { $ne: null }, password: PASSWORD }],
    ["a query object as the password", { email: EMAIL, password: { $ne: null } }],
    ["an empty password", { email: EMAIL, password: "" }],
  ])("rejects %s before counting or querying", async (_, input) => {
    expect(await logIn(input)).toBeNull();
    expect(allowLogin).not.toHaveBeenCalled();
    expect(connectToDatabase).not.toHaveBeenCalled();
    expect(User.findOne).not.toHaveBeenCalled();
  });

  it("normalises the email before the rate limit and the lookup", async () => {
    await logIn({ email: "  ADA@Example.com ", password: PASSWORD });
    expect(allowLogin).toHaveBeenCalledWith(EMAIL, IP);
    expect(User.findOne).toHaveBeenCalledWith({ email: EMAIL });
  });

  it("stops at the rate limit without looking at the account", async () => {
    vi.mocked(allowLogin).mockResolvedValue(false);
    const error = await logIn().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TooManyAttempts);
    expect(error).toHaveProperty("code", "too_many_attempts");
    expect(User.findOne).not.toHaveBeenCalled();
    expect(verifyPassword).not.toHaveBeenCalled();
  });

  it("counts the attempt before checking the password", async () => {
    await logIn();
    expect(allowLogin).toHaveBeenCalledBefore(vi.mocked(verifyPassword));
  });

  it("does the password work for an unknown email too", async () => {
    select.mockResolvedValue(null);
    vi.mocked(verifyPassword).mockResolvedValue(false);
    expect(await logIn()).toBeNull();
    expect(verifyPassword).toHaveBeenCalledWith(undefined, PASSWORD);
    expect(clearLoginAttempt).not.toHaveBeenCalled();
  });

  it("rejects a wrong password and keeps the attempt counted", async () => {
    vi.mocked(verifyPassword).mockResolvedValue(false);
    expect(await logIn()).toBeNull();
    expect(verifyPassword).toHaveBeenCalledWith("stored-hash", PASSWORD);
    expect(clearLoginAttempt).not.toHaveBeenCalled();
  });

  it("accepts the right password, clears the attempt and returns only the ID", async () => {
    expect(await logIn()).toEqual({ id: "user-1" });
    expect(clearLoginAttempt).toHaveBeenCalledWith(EMAIL, IP);
  });

  it("throws when the database fails instead of reporting a wrong password", async () => {
    const failure = new Error("database down");
    vi.mocked(connectToDatabase).mockRejectedValue(failure);
    await expect(logIn()).rejects.toBe(failure);
  });
});

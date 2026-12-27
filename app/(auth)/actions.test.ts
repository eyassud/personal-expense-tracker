import { AuthError, CredentialsSignin } from "@auth/core/errors";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signIn, signOut } from "@/auth";
import { TooManyAttempts } from "@/lib/auth/credentials";
import { allowSignUp } from "@/lib/auth/rate-limit";
import { createAccount } from "@/lib/auth/sign-up";
import { logIn, logOut, signUp } from "./actions";

// Plain Node cannot load next-auth, so use its real error classes directly.
vi.mock("next-auth", () => import("@auth/core/errors"));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/auth", () => ({ signIn: vi.fn(), signOut: vi.fn() }));
vi.mock("@/lib/auth/rate-limit", () => ({
  allowSignUp: vi.fn(),
  getClientIp: () => "203.0.113.7",
}));
vi.mock("@/lib/auth/sign-up", () => ({ createAccount: vi.fn() }));

const LOGIN = { email: "ada@example.com", password: "not-a-real-password" };
const SIGN_UP = { name: "Ada", ...LOGIN };
const redirected = new Error("REDIRECT");

beforeEach(() => {
  vi.resetAllMocks();
  // Like the real one, a successful sign-in throws a redirect.
  vi.mocked(signIn).mockRejectedValue(redirected);
  vi.mocked(allowSignUp).mockResolvedValue(true);
  vi.mocked(createAccount).mockResolvedValue(true);
});

describe("logIn", () => {
  it("returns field errors for invalid input without signing in", async () => {
    expect(await logIn({ email: "ada", password: "" })).toEqual({
      error: "Check the highlighted fields.",
      fieldErrors: {
        email: ["Enter a valid email address."],
        password: ["Enter your password."],
      },
    });
    expect(signIn).not.toHaveBeenCalled();
  });

  it("signs in and lets the redirect through", async () => {
    await expect(logIn(LOGIN)).rejects.toBe(redirected);
    expect(signIn).toHaveBeenCalledExactlyOnceWith("credentials", {
      ...LOGIN,
      redirectTo: "/dashboard",
    });
  });

  // NextAuth itself replaces URLs on other origins.
  it.each(["/expenses?page=2", "http://localhost:3000/expenses"])(
    "returns to %s after login",
    async (callbackUrl) => {
      await expect(logIn(LOGIN, callbackUrl)).rejects.toBe(redirected);
      expect(signIn).toHaveBeenCalledWith(
        "credentials",
        expect.objectContaining({ redirectTo: callbackUrl }),
      );
    },
  );

  it.each([["foo"], [""], [["/expenses"]], [{ toString: "/expenses" }]])(
    "goes to the dashboard when the callback URL is %j",
    async (callbackUrl) => {
      await expect(logIn(LOGIN, callbackUrl as string)).rejects.toBe(redirected);
      expect(signIn).toHaveBeenCalledWith(
        "credentials",
        expect.objectContaining({ redirectTo: "/dashboard" }),
      );
    },
  );

  it.each([
    [
      "too many attempts",
      () => new TooManyAttempts(),
      "Too many attempts. Try again in 15 minutes.",
    ],
    [
      "a wrong email or password",
      () => new CredentialsSignin(),
      "Email or password is incorrect.",
    ],
    [
      "another sign-in fault",
      () => new AuthError("database down"),
      "Could not log in. Try again in a moment.",
    ],
  ])("explains %s", async (_, makeError, message) => {
    vi.mocked(signIn).mockRejectedValue(makeError());
    expect(await logIn(LOGIN)).toEqual({ error: message });
  });
});

describe("signUp", () => {
  it("returns field errors for invalid input without creating anything", async () => {
    const result = await signUp({ ...SIGN_UP, password: "too-short" });
    expect(result).toEqual({
      error: "Check the highlighted fields.",
      fieldErrors: { password: ["Use at least 15 characters."] },
    });
    expect(allowSignUp).not.toHaveBeenCalled();
    expect(createAccount).not.toHaveBeenCalled();
  });

  it("creates the account, signs in and lets the redirect through", async () => {
    await expect(signUp(SIGN_UP)).rejects.toBe(redirected);
    expect(createAccount).toHaveBeenCalledExactlyOnceWith(SIGN_UP);
    expect(signIn).toHaveBeenCalledExactlyOnceWith("credentials", {
      ...LOGIN,
      redirectTo: "/dashboard",
    });
  });

  it("takes only the name, email and password from the client", async () => {
    const input = { ...SIGN_UP, currency: "EUR", _id: "chosen-by-client" };
    await expect(signUp(input)).rejects.toBe(redirected);
    expect(createAccount).toHaveBeenCalledExactlyOnceWith(SIGN_UP);
  });

  it("creates nothing when there are too many sign-ups", async () => {
    vi.mocked(allowSignUp).mockResolvedValue(false);
    expect(await signUp(SIGN_UP)).toEqual({
      error: "Too many sign-ups. Try again in an hour.",
    });
    expect(allowSignUp).toHaveBeenCalledWith("203.0.113.7");
    expect(createAccount).not.toHaveBeenCalled();
  });

  it("puts a duplicate email's error on the email field", async () => {
    vi.mocked(createAccount).mockResolvedValue(false);
    expect(await signUp(SIGN_UP)).toEqual({
      error: "Check the highlighted fields.",
      fieldErrors: {
        email: ["This email already has an account. Log in instead."],
      },
    });
    expect(signIn).not.toHaveBeenCalled();
  });

  it("says the account exists when only signing in failed", async () => {
    vi.mocked(signIn).mockRejectedValue(new AuthError("database down"));
    expect(await signUp(SIGN_UP)).toEqual({
      error: "Your account was created. Go to the login page to log in.",
    });
  });
});

describe("logOut", () => {
  it("signs out and goes to login", async () => {
    await logOut();
    expect(signOut).toHaveBeenCalledExactlyOnceWith({ redirectTo: "/login" });
  });
});

import { redirect } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { hashPassword, needsRehash, verifyAgainstDummy, verifyPassword } from "@/lib/auth/password";
import { deleteAllSessionRecords, requireUser } from "@/lib/auth/session";
import { deleteUserAndData, seedDefaultCategories } from "@/lib/data/account";
import { UserModel } from "@/lib/db/models";
import { logEvent, logServerError } from "@/lib/log";
import { AppError } from "@/lib/validation/results";

vi.mock("next/navigation", () => ({
  redirect: vi.fn(() => {
    throw new Error("NEXT_REDIRECT");
  }),
}));
vi.mock("react", () => ({ cache: <T>(fn: T) => fn }));
vi.mock("@/lib/db/connect", () => ({ connectDB: vi.fn() }));
vi.mock("@/lib/auth/password", () => ({
  hashPassword: vi.fn(),
  verifyPassword: vi.fn(),
  needsRehash: vi.fn(),
  verifyAgainstDummy: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({
  requireUser: vi.fn(),
  deleteAllSessionRecords: vi.fn(),
}));
vi.mock("@/lib/data/account", () => ({
  seedDefaultCategories: vi.fn(),
  deleteUserAndData: vi.fn(),
}));
vi.mock("@/lib/db/models", () => ({
  UserModel: { create: vi.fn(), findOne: vi.fn(), updateOne: vi.fn() },
}));
vi.mock("@/lib/log", () => ({ logEvent: vi.fn(), logServerError: vi.fn() }));

const {
  changePassword,
  createUserWithPassword,
  deleteAccount,
  getCurrentUser,
  getUserPreferences,
  signOutEverywhere,
  verifyCredentials,
} = await import("./auth");

const USER_ID = "64b7f0c2a1b2c3d4e5f60718";
const STORED = {
  _id: USER_ID,
  name: "Ada",
  email: "ada@example.com",
  passwordHash: "$argon2id$stored",
};

const users = vi.mocked(UserModel);

/** findOne(...).select("+passwordHash") resolving to `user`. */
function findWithPasswordReturns(user: unknown) {
  const select = vi.fn().mockResolvedValue(user);
  users.findOne.mockReturnValue({ select } as never);
  return select;
}

async function expectAppError(promise: Promise<unknown>, code: string, field?: string) {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(AppError);
  expect((error as AppError).code).toBe(code);
  if (field) expect((error as AppError).field).toBe(field);
}

beforeEach(() => {
  vi.mocked(hashPassword).mockResolvedValue("$argon2id$new");
  vi.mocked(verifyAgainstDummy).mockResolvedValue(false);
  vi.mocked(requireUser).mockResolvedValue({ userId: USER_ID });
});

describe("createUserWithPassword", () => {
  const input = {
    name: "Ada",
    email: "ada@example.com",
    password: "a long enough password",
    timezone: "UTC",
  };

  it("stores the hash, never the password, seeds categories and returns the id", async () => {
    users.create.mockResolvedValue({ _id: USER_ID } as never);

    await expect(createUserWithPassword(input)).resolves.toEqual({ id: USER_ID });
    expect(hashPassword).toHaveBeenCalledWith("a long enough password");
    expect(users.create).toHaveBeenCalledWith({
      name: "Ada",
      email: "ada@example.com",
      passwordHash: "$argon2id$new",
      timezone: "UTC",
    });
    expect(JSON.stringify(users.create.mock.calls)).not.toContain("a long enough password");
    expect(seedDefaultCategories).toHaveBeenCalledWith(USER_ID);
    expect(logEvent).toHaveBeenCalledWith("auth.signup", { userId: USER_ID });
  });

  it("gives a generic EMAIL_UNAVAILABLE error for an existing email", async () => {
    users.create.mockRejectedValue(Object.assign(new Error("E11000"), { code: 11000 }));
    const error = (await createUserWithPassword(input).catch((e: unknown) => e)) as AppError;

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ code: "EMAIL_UNAVAILABLE", field: "email" });
    // Doesn't reveal that the account exists.
    expect(`${error.title} ${error.description}`).not.toMatch(/already|exists|registered/i);
    expect(seedDefaultCategories).not.toHaveBeenCalled();
  });

  it("rethrows other database errors", async () => {
    const dbError = new Error("connection lost");
    users.create.mockRejectedValue(dbError);
    await expect(createUserWithPassword(input)).rejects.toBe(dbError);
  });

  it("deletes the half-created account when seeding categories fails", async () => {
    const seedError = new Error("insert failed");
    users.create.mockResolvedValue({ _id: USER_ID } as never);
    vi.mocked(seedDefaultCategories).mockRejectedValue(seedError);

    await expect(createUserWithPassword(input)).rejects.toBe(seedError);
    expect(deleteUserAndData).toHaveBeenCalledWith(USER_ID);
    expect(logEvent).not.toHaveBeenCalled();
  });
});

describe("verifyCredentials", () => {
  const input = { email: "ada@example.com", password: "pw" };

  it("looks the user up by email with the password hash selected", async () => {
    const select = findWithPasswordReturns(null);
    await verifyCredentials(input);
    expect(users.findOne).toHaveBeenCalledWith({ email: "ada@example.com" });
    expect(select).toHaveBeenCalledWith("+passwordHash");
  });

  it("runs the dummy check for an unknown email and returns null", async () => {
    findWithPasswordReturns(null);
    await expect(verifyCredentials(input)).resolves.toBeNull();
    expect(verifyAgainstDummy).toHaveBeenCalledWith("pw");
    expect(verifyPassword).not.toHaveBeenCalled();
  });

  it("returns null for a wrong password", async () => {
    findWithPasswordReturns(STORED);
    vi.mocked(verifyPassword).mockResolvedValue(false);
    await expect(verifyCredentials(input)).resolves.toBeNull();
    expect(verifyPassword).toHaveBeenCalledWith("$argon2id$stored", "pw");
  });

  it("returns only id, name and email on success", async () => {
    findWithPasswordReturns(STORED);
    vi.mocked(verifyPassword).mockResolvedValue(true);
    vi.mocked(needsRehash).mockReturnValue(false);

    const user = await verifyCredentials(input);
    expect(user).toEqual({ id: USER_ID, name: "Ada", email: "ada@example.com" });
    expect(user).not.toHaveProperty("passwordHash");
    expect(users.updateOne).not.toHaveBeenCalled();
  });

  it("rehashes a password stored with old parameters", async () => {
    findWithPasswordReturns(STORED);
    vi.mocked(verifyPassword).mockResolvedValue(true);
    vi.mocked(needsRehash).mockReturnValue(true);

    await verifyCredentials(input);
    expect(hashPassword).toHaveBeenCalledWith("pw");
    expect(users.updateOne).toHaveBeenCalledWith(
      { _id: USER_ID },
      { $set: { passwordHash: "$argon2id$new" } },
    );
  });

  it("still signs in when the rehash fails, and logs it", async () => {
    findWithPasswordReturns(STORED);
    vi.mocked(verifyPassword).mockResolvedValue(true);
    vi.mocked(needsRehash).mockReturnValue(true);
    const rehashError = new Error("write failed");
    users.updateOne.mockRejectedValue(rehashError);

    await expect(verifyCredentials(input)).resolves.toEqual({
      id: USER_ID,
      name: "Ada",
      email: "ada@example.com",
    });
    expect(logServerError).toHaveBeenCalledWith(rehashError, {
      operation: "password.rehash",
      userId: USER_ID,
    });
  });
});

describe("getCurrentUser", () => {
  function findLeanReturns(user: unknown) {
    users.findOne.mockReturnValue({ lean: vi.fn().mockResolvedValue(user) } as never);
  }

  it("returns the signed-in user's display details", async () => {
    findLeanReturns({ _id: USER_ID, name: "Ada", email: "ada@example.com" });
    await expect(getCurrentUser()).resolves.toEqual({
      id: USER_ID,
      name: "Ada",
      email: "ada@example.com",
    });
    expect(users.findOne).toHaveBeenCalledWith({ _id: USER_ID }, { name: 1, email: 1 });
  });

  it("redirects to /sign-in when the account no longer exists", async () => {
    findLeanReturns(null);
    await expect(getCurrentUser()).rejects.toThrow("NEXT_REDIRECT");
    expect(redirect).toHaveBeenCalledWith("/sign-in");
  });
});

describe("getUserPreferences", () => {
  function findLeanReturns(user: unknown) {
    const lean = vi.fn().mockResolvedValue(user);
    users.findOne.mockReturnValue({ lean } as never);
    return lean;
  }

  it("returns only the currency and time zone of the signed-in user", async () => {
    const lean = findLeanReturns({ _id: USER_ID, currency: "EUR", timezone: "Europe/Berlin" });
    await expect(getUserPreferences()).resolves.toEqual({
      currency: "EUR",
      timezone: "Europe/Berlin",
    });
    expect(users.findOne).toHaveBeenCalledWith({ _id: USER_ID }, { currency: 1, timezone: 1 });
    expect(lean).toHaveBeenCalled();
  });

  it("redirects to /sign-in when the account no longer exists", async () => {
    findLeanReturns(null);
    await expect(getUserPreferences()).rejects.toThrow("NEXT_REDIRECT");
    expect(redirect).toHaveBeenCalledWith("/sign-in");
  });

  it("propagates a rejected session check without querying", async () => {
    vi.mocked(requireUser).mockRejectedValueOnce(new Error("NEXT_REDIRECT"));
    await expect(getUserPreferences()).rejects.toThrow("NEXT_REDIRECT");
    expect(users.findOne).not.toHaveBeenCalled();
  });
});

describe("changePassword", () => {
  const input = { currentPassword: "old password!", newPassword: "brand new password" };

  it("loads the current user from the session, not from input", async () => {
    findWithPasswordReturns(STORED);
    vi.mocked(verifyPassword).mockResolvedValue(true);
    await changePassword(input);
    expect(requireUser).toHaveBeenCalled();
    expect(users.findOne).toHaveBeenCalledWith({ _id: USER_ID });
  });

  it("rejects a wrong current password", async () => {
    findWithPasswordReturns(STORED);
    vi.mocked(verifyPassword).mockResolvedValue(false);
    await expectAppError(changePassword(input), "WRONG_PASSWORD", "currentPassword");
    expect(users.updateOne).not.toHaveBeenCalled();
    expect(deleteAllSessionRecords).not.toHaveBeenCalled();
  });

  it("rejects a new password equal to the current one", async () => {
    findWithPasswordReturns(STORED);
    vi.mocked(verifyPassword).mockResolvedValue(true);
    await expectAppError(
      changePassword({ currentPassword: "same password!", newPassword: "same password!" }),
      "PASSWORD_UNCHANGED",
      "newPassword",
    );
    expect(users.updateOne).not.toHaveBeenCalled();
  });

  it("stores the new hash and ends every session", async () => {
    findWithPasswordReturns(STORED);
    vi.mocked(verifyPassword).mockResolvedValue(true);

    await changePassword(input);
    expect(hashPassword).toHaveBeenCalledWith("brand new password");
    expect(users.updateOne).toHaveBeenCalledWith(
      { _id: USER_ID },
      { $set: { passwordHash: "$argon2id$new" } },
    );
    expect(deleteAllSessionRecords).toHaveBeenCalledWith(USER_ID);
    expect(logEvent).toHaveBeenCalledWith("auth.password_changed", { userId: USER_ID });
  });

  it("redirects when the account no longer exists", async () => {
    findWithPasswordReturns(null);
    await expect(changePassword(input)).rejects.toThrow("NEXT_REDIRECT");
    expect(redirect).toHaveBeenCalledWith("/sign-in");
  });
});

describe("signOutEverywhere", () => {
  it("deletes every session of the current user", async () => {
    await signOutEverywhere();
    expect(deleteAllSessionRecords).toHaveBeenCalledWith(USER_ID);
    expect(logEvent).toHaveBeenCalledWith("auth.signout_everywhere", { userId: USER_ID });
  });
});

describe("deleteAccount", () => {
  const input = { confirmEmail: "ada@example.com", currentPassword: "pw" };

  it("rejects a confirmation email that doesn't match the account", async () => {
    findWithPasswordReturns(STORED);
    await expectAppError(
      deleteAccount({ ...input, confirmEmail: "someone@example.com" }),
      "CONFIRMATION_MISMATCH",
      "confirmEmail",
    );
    expect(verifyPassword).not.toHaveBeenCalled();
    expect(deleteUserAndData).not.toHaveBeenCalled();
  });

  it("rejects a wrong password", async () => {
    findWithPasswordReturns(STORED);
    vi.mocked(verifyPassword).mockResolvedValue(false);
    await expectAppError(deleteAccount(input), "WRONG_PASSWORD", "currentPassword");
    expect(deleteUserAndData).not.toHaveBeenCalled();
  });

  it("deletes the account and its data after re-authentication", async () => {
    findWithPasswordReturns(STORED);
    vi.mocked(verifyPassword).mockResolvedValue(true);

    await deleteAccount(input);
    expect(verifyPassword).toHaveBeenCalledWith("$argon2id$stored", "pw");
    expect(deleteUserAndData).toHaveBeenCalledWith(USER_ID);
    expect(logEvent).toHaveBeenCalledWith("auth.account_deleted", { userId: USER_ID });
  });
});

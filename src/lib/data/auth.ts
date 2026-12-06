import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { hashPassword, needsRehash, verifyAgainstDummy, verifyPassword } from "@/lib/auth/password";
import { deleteAllSessionRecords, requireUser } from "@/lib/auth/session";
import { deleteUserAndData, seedDefaultCategories } from "@/lib/data/account";
import { connectDB } from "@/lib/db/connect";
import { UserModel } from "@/lib/db/models";
import { logEvent, logServerError } from "@/lib/log";
import type {
  ChangePasswordInput,
  DeleteAccountInput,
  SignInInput,
  SignUpInput,
} from "@/lib/validation/account";
import { AppError } from "@/lib/validation/results";

/** What the UI may know about the signed-in user (docs/auth.md §6.2). */
export type CurrentUser = { id: string; name: string; email: string };

function isDuplicateKeyError(error: unknown): boolean {
  return (error as { code?: number } | null)?.code === 11000;
}

/**
 * Creates an account and its default categories. An existing email gets the
 * same generic message as any other refusal, so sign-up can't be used to find
 * registered emails (docs/auth.md §6.1).
 */
export async function createUserWithPassword(input: SignUpInput): Promise<{ id: string }> {
  await connectDB();
  const passwordHash = await hashPassword(input.password);

  let userId: string;
  try {
    const user = await UserModel.create({
      name: input.name,
      email: input.email,
      passwordHash,
      timezone: input.timezone,
    });
    userId = String(user._id);
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AppError("EMAIL_UNAVAILABLE", {
        title: "We couldn't create your account",
        description: "We couldn't create an account with these details.",
        field: "email",
      });
    }
    throw error;
  }

  try {
    await seedDefaultCategories(userId);
  } catch (error) {
    // Don't leave a half-created account behind; the user can simply retry.
    await deleteUserAndData(userId);
    throw error;
  }

  logEvent("auth.signup", { userId });
  return { id: userId };
}

/**
 * Checks an email and password. Returns the user on success and null for an
 * unknown email or a wrong password, taking similar time either way.
 */
export async function verifyCredentials(input: SignInInput): Promise<CurrentUser | null> {
  await connectDB();
  const user = await UserModel.findOne({ email: input.email }).select("+passwordHash");
  if (!user) return verifyAgainstDummy(input.password).then(() => null);

  const valid = await verifyPassword(user.passwordHash, input.password);
  if (!valid) return null;

  if (needsRehash(user.passwordHash)) {
    try {
      await UserModel.updateOne(
        { _id: user._id },
        { $set: { passwordHash: await hashPassword(input.password) } },
      );
    } catch (error) {
      logServerError(error, { operation: "password.rehash", userId: String(user._id) });
    }
  }

  return { id: String(user._id), name: user.name, email: user.email };
}

/** The signed-in user's display details. A deleted account counts as signed out. */
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const { userId } = await requireUser();
  await connectDB();
  const user = await UserModel.findOne({ _id: userId }, { name: 1, email: 1 }).lean();
  if (!user) redirect("/sign-in");
  return { id: String(user._id), name: user.name, email: user.email };
});

/** Display preferences: amounts are shown in `currency`, "today" is in `timezone`. */
export type UserPreferences = { currency: string; timezone: string };

export const getUserPreferences = cache(async (): Promise<UserPreferences> => {
  const { userId } = await requireUser();
  await connectDB();
  const user = await UserModel.findOne({ _id: userId }, { currency: 1, timezone: 1 }).lean();
  if (!user) redirect("/sign-in");
  return { currency: user.currency, timezone: user.timezone };
});

async function loadUserWithPassword(userId: string) {
  const user = await UserModel.findOne({ _id: userId }).select("+passwordHash");
  if (!user) redirect("/sign-in");
  return user;
}

const wrongPassword = () =>
  new AppError("WRONG_PASSWORD", {
    title: "Your current password is incorrect",
    description: "Enter your current password.",
    field: "currentPassword",
  });

/** Changes the password and ends every session, including this one (docs/auth.md §6.4). */
export async function changePassword(input: ChangePasswordInput): Promise<void> {
  const { userId } = await requireUser();
  await connectDB();
  const user = await loadUserWithPassword(userId);

  if (!(await verifyPassword(user.passwordHash, input.currentPassword))) throw wrongPassword();
  if (input.currentPassword === input.newPassword) {
    throw new AppError("PASSWORD_UNCHANGED", {
      title: "Choose a new password",
      description: "Use a password different from your current one.",
      field: "newPassword",
    });
  }

  await UserModel.updateOne(
    { _id: userId },
    { $set: { passwordHash: await hashPassword(input.newPassword) } },
  );
  await deleteAllSessionRecords(userId);
  logEvent("auth.password_changed", { userId });
}

/** Ends every session of the current user, on every device. */
export async function signOutEverywhere(): Promise<void> {
  const { userId } = await requireUser();
  await deleteAllSessionRecords(userId);
  logEvent("auth.signout_everywhere", { userId });
}

/** Deletes the account and all its data after re-authentication (docs/auth.md §6.4). */
export async function deleteAccount(input: DeleteAccountInput): Promise<void> {
  const { userId } = await requireUser();
  await connectDB();
  const user = await loadUserWithPassword(userId);

  if (input.confirmEmail !== user.email) {
    throw new AppError("CONFIRMATION_MISMATCH", {
      title: "The email doesn't match",
      description: "Enter the email address of this account.",
      field: "confirmEmail",
    });
  }
  if (!(await verifyPassword(user.passwordHash, input.currentPassword))) throw wrongPassword();

  await deleteUserAndData(userId);
  logEvent("auth.account_deleted", { userId });
}

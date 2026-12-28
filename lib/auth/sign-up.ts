import "server-only";
import { connectToDatabase } from "@/lib/db/connect";
import { createDefaultCategories } from "@/lib/db/default-categories";
import { isDuplicateKey } from "@/lib/db/errors";
import { Category } from "@/lib/db/models/category";
import { User } from "@/lib/db/models/user";
import type { SignUpInput } from "@/lib/validation/auth";
import { hashPassword } from "./password";

/** Returns false if the email is already registered. */
export async function createAccount({ name, email, password }: SignUpInput) {
  await connectToDatabase();
  // The unique index rejects duplicates, so wait until it exists.
  await User.init();

  const passwordHash = await hashPassword(password);
  let user;
  try {
    user = await User.create({ name, email, passwordHash });
  } catch (error) {
    if (isDuplicateKey(error)) return false;
    throw error;
  }

  try {
    await createDefaultCategories(user._id);
  } catch (error) {
    // Leave nothing behind, so the person can try again.
    // Settle both, so that one failing neither stops the other nor hides the
    // original error.
    await Promise.allSettled([
      Category.deleteMany({ userId: user._id }),
      User.deleteOne({ _id: user._id }),
    ]);
    throw error;
  }
  return true;
}

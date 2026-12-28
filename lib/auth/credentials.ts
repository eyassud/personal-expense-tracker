import "server-only";
import { CredentialsSignin } from "next-auth";
import { connectToDatabase } from "@/lib/db/connect";
import { User } from "@/lib/db/models/user";
import { loginSchema } from "@/lib/validation/auth";
import { verifyPassword } from "./password";
import { allowLogin, clearLoginAttempt, getClientIp } from "./rate-limit";

export class TooManyAttempts extends CredentialsSignin {
  code = "too_many_attempts";
}

/** Runs for every login, including direct calls to NextAuth's endpoint. */
export async function verifyCredentials(input: unknown, headers: Headers) {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return null;
  const { email, password } = parsed.data;
  const ip = getClientIp(headers);

  if (!(await allowLogin(email, ip))) throw new TooManyAttempts();

  await connectToDatabase();
  const user = await User.findOne({ email }).select("+passwordHash");
  const valid = await verifyPassword(user?.passwordHash, password);
  if (!user || !valid) return null;

  await clearLoginAttempt(email, ip);
  return { id: user.id as string };
}

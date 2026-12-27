"use server";

import { AuthError } from "next-auth";
import { headers } from "next/headers";
import { signIn, signOut } from "@/auth";
import { TooManyAttempts } from "@/lib/auth/credentials";
import { allowSignUp, getClientIp } from "@/lib/auth/rate-limit";
import { createAccount } from "@/lib/auth/sign-up";
import {
  loginSchema,
  signUpSchema,
  type LoginInput,
  type SignUpInput,
} from "@/lib/validation/auth";
import {
  fieldError,
  invalidInput,
  type ActionState,
} from "@/lib/validation/result";

const HOME = "/dashboard";

/**
 * The type is not enforced at run time, and NextAuth throws on a malformed
 * URL. It replaces a URL on another origin with this app's own.
 */
function isUsableUrl(url: unknown): url is string {
  return typeof url === "string" && (url.startsWith("/") || URL.canParse(url));
}

export async function logIn(
  input: LoginInput,
  callbackUrl?: string,
): Promise<ActionState> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);

  try {
    return await signIn("credentials", {
      ...parsed.data,
      redirectTo: isUsableUrl(callbackUrl) ? callbackUrl : HOME,
    });
  } catch (error) {
    if (error instanceof TooManyAttempts) {
      return { error: "Too many attempts. Try again in 15 minutes." };
    }
    if (error instanceof AuthError) {
      return {
        error:
          error.type === "CredentialsSignin"
            ? "Email or password is incorrect."
            : "Could not log in. Try again in a moment.",
      };
    }
    throw error; // A successful login throws Next.js's redirect.
  }
}

export async function signUp(input: SignUpInput): Promise<ActionState> {
  const parsed = signUpSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);

  if (!(await allowSignUp(getClientIp(await headers())))) {
    return { error: "Too many sign-ups. Try again in an hour." };
  }

  if (!(await createAccount(parsed.data))) {
    return fieldError(
      "email",
      "This email already has an account. Log in instead.",
    );
  }

  const { email, password } = parsed.data;
  try {
    return await signIn("credentials", { email, password, redirectTo: HOME });
  } catch (error) {
    if (error instanceof AuthError) {
      return {
        error: "Your account was created. Go to the login page to log in.",
      };
    }
    throw error; // A successful login throws Next.js's redirect.
  }
}

export async function logOut() {
  await signOut({ redirectTo: "/login" });
}

"use server";

import { headers } from "next/headers";

import { runAction } from "@/lib/actions/run-action";
import { hit, LIMITS, rateLimitKeys } from "@/lib/auth/rate-limit";
import { getClientIp } from "@/lib/auth/request";
import { createUserWithPassword } from "@/lib/data/auth";
import { logEvent } from "@/lib/log";
import { signUpSchema } from "@/lib/validation/account";
import { formDataToObject } from "@/lib/validation/form-data";
import { AppError, success, validationFailed, type ActionResult } from "@/lib/validation/results";

/**
 * Creates an account (docs/auth.md §6.1). Returns no user data: the form signs
 * in with the credentials it already has.
 */
export async function signUp(formData: FormData): Promise<ActionResult> {
  return runAction("signUp", async () => {
    const parsed = signUpSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) return validationFailed(parsed.error);

    const ip = getClientIp(await headers());
    if (await hit(rateLimitKeys.signUpIp(ip), LIMITS.signUpPerIp)) {
      logEvent("auth.signup.blocked", { ip });
      throw new AppError("RATE_LIMITED", {
        title: "Too many attempts",
        description: "Try again in a little while.",
      });
    }

    await createUserWithPassword(parsed.data);
    return success();
  });
}

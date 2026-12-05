"use server";

import { runAction } from "@/lib/actions/run-action";
import { changePassword, deleteAccount, signOutEverywhere } from "@/lib/data/auth";
import { changePasswordSchema, deleteAccountSchema } from "@/lib/validation/account";
import { formDataToObject } from "@/lib/validation/form-data";
import { success, validationFailed, type ActionResult } from "@/lib/validation/results";

/**
 * Account security actions (docs/auth.md §6.4). Each ends the user's sessions on
 * the server; the client then calls signOut() to clear its cookie.
 */

export async function changePasswordAction(formData: FormData): Promise<ActionResult> {
  return runAction("changePassword", async () => {
    const parsed = changePasswordSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) return validationFailed(parsed.error);
    await changePassword(parsed.data);
    return success();
  });
}

export async function signOutEverywhereAction(): Promise<ActionResult> {
  return runAction("signOutEverywhere", async () => {
    await signOutEverywhere();
    return success();
  });
}

export async function deleteAccountAction(formData: FormData): Promise<ActionResult> {
  return runAction("deleteAccount", async () => {
    const parsed = deleteAccountSchema.safeParse(formDataToObject(formData));
    if (!parsed.success) return validationFailed(parsed.error);
    await deleteAccount(parsed.data);
    return success();
  });
}

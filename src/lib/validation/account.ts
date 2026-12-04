import { z } from "zod";

import { currentPassword, email, newPassword, personName, timezone } from "./primitives";

/** Schemas for sign-up, sign-in and account security. None contains a userId. */

export const signUpSchema = z.strictObject({
  name: personName,
  email,
  password: newPassword,
  timezone,
});

export const signInSchema = z.strictObject({
  email,
  password: currentPassword,
});

export const changePasswordSchema = z.strictObject({
  currentPassword,
  newPassword,
});

export const deleteAccountSchema = z.strictObject({
  confirmEmail: email,
  currentPassword,
});

export type SignUpInput = z.output<typeof signUpSchema>;
export type SignInInput = z.output<typeof signInSchema>;
export type ChangePasswordInput = z.output<typeof changePasswordSchema>;
export type DeleteAccountInput = z.output<typeof deleteAccountSchema>;

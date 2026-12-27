"use client";

import { PASSWORD_MIN_LENGTH, signUpSchema } from "@/lib/validation/auth";
import { validateWith } from "@/lib/validation/validate-with";
import { signUp } from "../actions";
import { AuthForm } from "./auth-form";
import { AuthField, PasswordField } from "./fields";

const validateName = validateWith(signUpSchema.shape.name);
const validateEmail = validateWith(signUpSchema.shape.email);
const validatePassword = validateWith(signUpSchema.shape.password);

export function SignupForm() {
  return (
    <AuthForm
      action={signUp}
      submitLabel="Create account"
      failureMessage="Could not create your account. Check your connection and try again."
    >
      <AuthField
        label="Name"
        name="name"
        autoComplete="name"
        validate={validateName}
      />
      <AuthField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        validate={validateEmail}
      />
      <PasswordField
        autoComplete="new-password"
        description={`Use at least ${PASSWORD_MIN_LENGTH} characters.`}
        validate={validatePassword}
      />
    </AuthForm>
  );
}

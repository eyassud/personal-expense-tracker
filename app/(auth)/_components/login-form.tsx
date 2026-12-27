"use client";

import { loginSchema } from "@/lib/validation/auth";
import { validateWith } from "@/lib/validation/validate-with";
import { logIn } from "../actions";
import { AuthForm } from "./auth-form";
import { AuthField, PasswordField } from "./fields";

const validateEmail = validateWith(loginSchema.shape.email);
const validatePassword = validateWith(loginSchema.shape.password);

/** Adds the page the visitor first asked for, which the proxy put in the URL. */
function logInAndReturn(formData: FormData) {
  // Read on submit. A field streamed in from `searchParams` can arrive after a
  // fast visitor, or a password manager, has already submitted the form.
  const callbackUrl = new URLSearchParams(window.location.search).get(
    "callbackUrl",
  );
  if (callbackUrl) formData.set("callbackUrl", callbackUrl);
  return logIn(formData);
}

export function LoginForm() {
  return (
    <AuthForm
      action={logInAndReturn}
      submitLabel="Log in"
      failureMessage="Could not log in. Check your connection and try again."
    >
      <AuthField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        validate={validateEmail}
      />
      <PasswordField
        autoComplete="current-password"
        validate={validatePassword}
      />
    </AuthForm>
  );
}

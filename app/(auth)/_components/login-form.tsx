"use client";

import { loginSchema, type LoginInput } from "@/lib/validation/auth";
import { validateWith } from "@/lib/validation/validate-with";
import { logIn } from "../actions";
import { AuthForm } from "./auth-form";
import { AuthField, PasswordField } from "./fields";
import { useAuthInput } from "./use-auth-input";

const validateEmail = validateWith(loginSchema.shape.email);
const validatePassword = validateWith(loginSchema.shape.password);

/** Adds the page the visitor first asked for, which the proxy put in the URL. */
function logInAndReturn(input: LoginInput) {
  // Read on submit. A field streamed in from `searchParams` can arrive after a
  // fast visitor, or a password manager, has already submitted the form.
  const callbackUrl = new URLSearchParams(window.location.search).get(
    "callbackUrl",
  );
  return logIn(input, callbackUrl ?? undefined);
}

export function LoginForm() {
  const { input, setField } = useAuthInput({ email: "", password: "" });

  return (
    <AuthForm
      input={input}
      action={logInAndReturn}
      submitLabel="Log in"
      failureMessage="Could not log in. Check your connection and try again."
    >
      <AuthField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        value={input.email}
        onChange={(value) => setField("email", value)}
        validate={validateEmail}
      />
      <PasswordField
        autoComplete="current-password"
        value={input.password}
        onChange={(value) => setField("password", value)}
        validate={validatePassword}
      />
    </AuthForm>
  );
}

"use client";

import { PASSWORD_MIN_LENGTH, signUpSchema } from "@/lib/validation/auth";
import { validateWith } from "@/lib/validation/validate-with";
import { signUp } from "../actions";
import { AuthForm } from "./auth-form";
import { AuthField, PasswordField } from "./fields";
import { useAuthInput } from "./use-auth-input";

const validateName = validateWith(signUpSchema.shape.name);
const validateEmail = validateWith(signUpSchema.shape.email);
const validatePassword = validateWith(signUpSchema.shape.password);

export function SignupForm() {
  const { input, setField } = useAuthInput({
    name: "",
    email: "",
    password: "",
  });

  return (
    <AuthForm
      input={input}
      action={signUp}
      submitLabel="Create account"
      failureMessage="Could not create your account. Check your connection and try again."
    >
      <AuthField
        label="Name"
        name="name"
        autoComplete="name"
        value={input.name}
        onChange={(value) => setField("name", value)}
        validate={validateName}
      />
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
        autoComplete="new-password"
        description={`Use at least ${PASSWORD_MIN_LENGTH} characters.`}
        value={input.password}
        onChange={(value) => setField("password", value)}
        validate={validatePassword}
      />
    </AuthForm>
  );
}

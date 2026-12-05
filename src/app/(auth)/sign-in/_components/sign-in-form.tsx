"use client";

import { Alert, Button, FieldError, Form, Input, Label, Spinner, TextField } from "@heroui/react";
import { signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

import { FormAlert } from "@/components/form-alert";
import { PasswordField } from "@/components/password-field";
import { useFormResult } from "@/components/use-form-result";
import { signInSchema } from "@/lib/validation/account";

const RATE_LIMITED_ERROR = "rate_limited";

/** Only same-origin paths under /app (docs/auth.md §6.2); the server checks again. */
function safeCallbackUrl(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/app";
  try {
    const url = new URL(value, window.location.origin);
    const isApp = url.pathname === "/app" || url.pathname.startsWith("/app/");
    return url.origin === window.location.origin && isApp ? url.pathname + url.search : "/app";
  } catch {
    return "/app";
  }
}

export function SignInForm() {
  const searchParams = useSearchParams();
  const passwordChanged = searchParams.get("reason") === "password-changed";
  const [pending, setPending] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const form = useFormResult(formRef);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    const input = form.validate(signInSchema, {
      email: data.get("email") ?? "",
      password: data.get("password") ?? "",
    });
    if (!input) return;

    setPending(true);
    form.clear();
    try {
      const callbackUrl = safeCallbackUrl(searchParams.get("callbackUrl"));
      const result = await signIn("credentials", { ...input, redirect: false, callbackUrl });
      if (result?.ok && !result.error) {
        // A full navigation so every server component renders for the new session.
        window.location.assign(callbackUrl);
        return;
      }
      form.showError(
        result?.error === RATE_LIMITED_ERROR
          ? { title: "Too many attempts", description: "Try again in a few minutes." }
          : { title: "Email or password is incorrect" },
      );
    } catch {
      form.showNetworkError();
    }
    setPending(false);
  }

  return (
    <Form
      ref={formRef}
      className="flex flex-col gap-4"
      validationBehavior="aria"
      validationErrors={form.fieldErrors}
      onSubmit={handleSubmit}
    >
      {passwordChanged && !form.formError ? (
        <Alert status="success">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Password changed</Alert.Title>
            <Alert.Description>Sign in again with your new password.</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}
      <FormAlert error={form.formError} />

      <TextField fullWidth isRequired name="email" type="email" autoComplete="email">
        <Label>Email</Label>
        <Input />
        <FieldError />
      </TextField>

      <PasswordField name="password" label="Password" autoComplete="current-password" />

      <Button type="submit" variant="primary" className="w-full" isPending={pending}>
        {pending ? <Spinner size="sm" color="current" /> : null}
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </Form>
  );
}

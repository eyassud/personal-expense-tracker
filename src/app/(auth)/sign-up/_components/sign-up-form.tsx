"use client";

import { Button, FieldError, Form, Input, Label, Spinner, TextField } from "@heroui/react";
import { signIn } from "next-auth/react";
import { useRef, useState, type FormEvent } from "react";

import { FormAlert } from "@/components/form-alert";
import { PasswordField } from "@/components/password-field";
import { useFormResult } from "@/components/use-form-result";
import { signUpSchema } from "@/lib/validation/account";

import { signUp } from "../actions";

export function SignUpForm() {
  const [pending, setPending] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const form = useFormResult(formRef);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const formData = new FormData(event.currentTarget);
    formData.set("timezone", Intl.DateTimeFormat().resolvedOptions().timeZone ?? "UTC");

    const input = form.validate(signUpSchema, {
      name: formData.get("name") ?? "",
      email: formData.get("email") ?? "",
      password: formData.get("password") ?? "",
      timezone: formData.get("timezone") ?? "",
    });
    if (!input) return;

    setPending(true);
    form.clear();
    try {
      const result = await signUp(formData);
      if (!result.ok) {
        form.showResult(result);
        setPending(false);
        return;
      }
      const signedIn = await signIn("credentials", {
        email: input.email,
        password: input.password,
        redirect: false,
      });
      // If the automatic sign-in fails, the account still exists: send them to sign in.
      window.location.assign(signedIn?.ok && !signedIn.error ? "/app" : "/sign-in");
    } catch {
      form.showNetworkError();
      setPending(false);
    }
  }

  return (
    <Form
      ref={formRef}
      className="flex flex-col gap-4"
      validationBehavior="aria"
      validationErrors={form.fieldErrors}
      onSubmit={handleSubmit}
    >
      <FormAlert error={form.formError} />

      <TextField fullWidth isRequired name="name" autoComplete="name" maxLength={100}>
        <Label>Name</Label>
        <Input />
        <FieldError />
      </TextField>

      <TextField fullWidth isRequired name="email" type="email" autoComplete="email">
        <Label>Email</Label>
        <Input />
        <FieldError />
      </TextField>

      <PasswordField
        name="password"
        label="Password"
        autoComplete="new-password"
        description="At least 12 characters. Spaces are allowed."
      />

      <Button type="submit" variant="primary" className="w-full" isPending={pending}>
        {pending ? <Spinner size="sm" color="current" /> : null}
        {pending ? "Creating account…" : "Create account"}
      </Button>
    </Form>
  );
}

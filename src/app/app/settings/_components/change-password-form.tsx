"use client";

import { Button, Form, Spinner } from "@heroui/react";
import { signOut } from "next-auth/react";
import { useRef, useState, type FormEvent } from "react";

import { FormAlert } from "@/components/form-alert";
import { PasswordField } from "@/components/password-field";
import { useFormResult } from "@/components/use-form-result";
import { changePasswordSchema } from "@/lib/validation/account";

import { changePasswordAction } from "../actions";

export function ChangePasswordForm() {
  const [pending, setPending] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const form = useFormResult(formRef);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const formData = new FormData(event.currentTarget);
    const input = form.validate(changePasswordSchema, {
      currentPassword: formData.get("currentPassword") ?? "",
      newPassword: formData.get("newPassword") ?? "",
    });
    if (!input) return;

    setPending(true);
    form.clear();
    try {
      const result = await changePasswordAction(formData);
      if (result.ok) {
        // Every session record is gone; clear this browser's cookie and sign in again.
        await signOut({ callbackUrl: "/sign-in?reason=password-changed" });
        return;
      }
      form.showResult(result);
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
      <FormAlert error={form.formError} />
      <PasswordField name="currentPassword" label="Current password" autoComplete="current-password" />
      <PasswordField
        name="newPassword"
        label="New password"
        autoComplete="new-password"
        description="At least 12 characters. Spaces are allowed."
      />
      <Button type="submit" variant="primary" className="self-start" isPending={pending}>
        {pending ? <Spinner size="sm" color="current" /> : null}
        {pending ? "Changing password…" : "Change password"}
      </Button>
    </Form>
  );
}

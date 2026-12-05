"use client";

import { AlertDialog, Button, FieldError, Form, Input, Label, Spinner, TextField, Typography } from "@heroui/react";
import { signOut } from "next-auth/react";
import { useRef, useState, type FormEvent } from "react";

import { FormAlert } from "@/components/form-alert";
import { PasswordField } from "@/components/password-field";
import { useFormResult } from "@/components/use-form-result";
import { deleteAccountSchema } from "@/lib/validation/account";

import { deleteAccountAction } from "../actions";

const FORM_ID = "delete-account-form";

/** Confirmation with re-authentication before deleting the account (docs/auth.md §6.4). */
export function DeleteAccountDialog() {
  const [pending, setPending] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const form = useFormResult(formRef);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const formData = new FormData(event.currentTarget);
    const input = form.validate(deleteAccountSchema, {
      confirmEmail: formData.get("confirmEmail") ?? "",
      currentPassword: formData.get("currentPassword") ?? "",
    });
    if (!input) return;

    setPending(true);
    form.clear();
    try {
      const result = await deleteAccountAction(formData);
      if (result.ok) {
        await signOut({ callbackUrl: "/sign-in" });
        return;
      }
      form.showResult(result);
    } catch {
      form.showNetworkError();
    }
    setPending(false);
  }

  return (
    <AlertDialog onOpenChange={(open) => !open && form.clear()}>
      <Button variant="danger">Delete account</Button>
      <AlertDialog.Backdrop isDismissable={!pending}>
        <AlertDialog.Container>
          <AlertDialog.Dialog className="sm:max-w-md">
            <AlertDialog.Header>
              <AlertDialog.Icon status="danger" />
              <AlertDialog.Heading>Delete your account?</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>
              <Form
                id={FORM_ID}
                ref={formRef}
                className="flex flex-col gap-4"
                validationBehavior="aria"
                validationErrors={form.fieldErrors}
                onSubmit={handleSubmit}
              >
                <Typography.Paragraph size="sm">
                  This permanently deletes your account, expenses and categories, and signs you out
                  everywhere. Enter your email and password to confirm.
                </Typography.Paragraph>
                <FormAlert error={form.formError} />
                <TextField fullWidth isRequired name="confirmEmail" type="email" autoComplete="email">
                  <Label>Email</Label>
                  <Input />
                  <FieldError />
                </TextField>
                <PasswordField name="currentPassword" label="Password" autoComplete="current-password" />
              </Form>
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button slot="close" variant="tertiary" isDisabled={pending}>
                Cancel
              </Button>
              <Button type="submit" form={FORM_ID} variant="danger" isPending={pending}>
                {pending ? <Spinner size="sm" color="current" /> : null}
                {pending ? "Deleting…" : "Delete account"}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </AlertDialog>
  );
}

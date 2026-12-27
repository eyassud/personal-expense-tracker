"use client";

import { Button, Form } from "@heroui/react";
import { ErrorAlert } from "@/app/_components/error-alert";
import type { ActionState } from "@/lib/validation/result";
import { useFormAction } from "@/lib/validation/use-form-action";

type AuthFormProps<Input> = {
  input: Input;
  action: (input: Input) => Promise<ActionState>;
  submitLabel: string;
  failureMessage: string;
  children: React.ReactNode;
};

export function AuthForm<Input>({
  input,
  action,
  submitLabel,
  failureMessage,
  children,
}: AuthFormProps<Input>) {
  const { error, fieldErrors, isPending, submit, handleInvalid } =
    useFormAction(action, { failureMessage });

  return (
    // method="post" keeps credentials out of the URL if the form is submitted
    // before hydration.
    <Form
      method="post"
      className="flex flex-col gap-4"
      validationErrors={fieldErrors}
      onInvalid={handleInvalid}
      onSubmit={(event) => {
        event.preventDefault();
        submit(input);
      }}
    >
      {error ? <ErrorAlert title={error} /> : null}
      {children}
      <Button type="submit" variant="secondary" fullWidth isPending={isPending}>
        {submitLabel}
      </Button>
    </Form>
  );
}

"use client";

import { Button, Spinner } from "@heroui/react";
import { signOut } from "next-auth/react";
import { useState } from "react";

import { FormAlert } from "@/components/form-alert";
import { messages } from "@/lib/validation/messages";
import type { FormError } from "@/lib/validation/results";

import { signOutEverywhereAction } from "../actions";

export function SignOutEverywhere() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<FormError>();

  async function handlePress() {
    setPending(true);
    setError(undefined);
    try {
      const result = await signOutEverywhereAction();
      if (result.ok) {
        await signOut({ callbackUrl: "/sign-in" });
        return;
      }
      setError(result.formError);
    } catch {
      setError({ title: messages.form.network });
    }
    setPending(false);
  }

  return (
    <div className="flex flex-col gap-4">
      <FormAlert error={error} />
      <Button variant="secondary" className="self-start" isPending={pending} onPress={handlePress}>
        {pending ? <Spinner size="sm" color="current" /> : null}
        Sign out of all devices
      </Button>
    </div>
  );
}

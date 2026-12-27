"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";
import { CHECK_FIELDS, type ActionState } from "./result";

type Options = {
  onSuccess?: () => void;
  /** Shown when the request itself fails, such as when offline. */
  failureMessage?: string;
};

export function useFormAction(
  // Actions that redirect on success resolve to nothing.
  action: (formData: FormData) => Promise<ActionState | undefined>,
  {
    onSuccess,
    failureMessage = "Could not save. Check your connection and try again.",
  }: Options = {},
) {
  const [state, setState] = useState<ActionState>({ error: null });
  const [isPending, startTransition] = useTransition();

  function submit(formData: FormData) {
    // Clear the last error now: after a redirect there is no later chance, and
    // Next.js keeps this form's state while the page is hidden.
    setState({ error: null });
    startTransition(async () => {
      let next: ActionState;
      try {
        next = (await action(formData)) ?? { error: null };
      } catch (error) {
        unstable_rethrow(error); // Lets redirects through, such as to /login.
        next = { error: failureMessage };
      }
      startTransition(() => setState(next));
      if (next.error === null) onSuccess?.();
    });
  }

  // The browser stopped the submit because a field is invalid.
  function handleInvalid() {
    setState((current) => ({ ...current, error: CHECK_FIELDS }));
  }

  return { ...state, isPending, submit, handleInvalid };
}

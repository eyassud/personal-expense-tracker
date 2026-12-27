"use client";

import { useLayoutEffect, useState } from "react";

/** Holds what the visitor has typed into a login or sign-up form. */
export function useAuthInput<Input extends { password: string }>(
  initial: Input,
) {
  const [input, setInput] = useState(initial);

  // Navigating away hides this route instead of unmounting it, so clear the
  // password explicitly rather than leaving it in the hidden page.
  useLayoutEffect(
    () => () => setInput((current) => ({ ...current, password: "" })),
    [],
  );

  function setField(name: keyof Input, value: string) {
    setInput((current) => ({ ...current, [name]: value }));
  }

  return { input, setField };
}

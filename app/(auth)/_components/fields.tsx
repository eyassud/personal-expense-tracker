"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";

const inputClassName =
  "h-11 w-full rounded-lg border border-zinc-300 bg-transparent px-3 text-base outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/30 sm:text-sm dark:border-zinc-700";

type TextFieldProps = {
  label: string;
  name: string;
  type?: "text" | "email";
  autoComplete: string;
};

export function TextField({
  label,
  name,
  type = "text",
  autoComplete,
}: TextFieldProps) {
  const id = useId();

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        autoComplete={autoComplete}
        required
        className={inputClassName}
      />
    </div>
  );
}

type PasswordFieldProps = {
  autoComplete: "current-password" | "new-password";
  minLength?: number;
};

export function PasswordField({ autoComplete, minLength }: PasswordFieldProps) {
  const id = useId();
  const hintId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [visible, setVisible] = useState(false);

  // Navigating away hides this route instead of unmounting it, so clear the
  // password explicitly rather than leaving it in the hidden DOM.
  useLayoutEffect(() => {
    const input = inputRef.current;
    return () => {
      if (input) input.value = "";
      setVisible(false);
    };
  }, []);

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        Password
      </label>
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          name="password"
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          minLength={minLength}
          aria-describedby={minLength ? hintId : undefined}
          required
          className={`${inputClassName} pr-16`}
        />
        <button
          type="button"
          aria-label={visible ? "Hide password" : "Show password"}
          onClick={() => setVisible((current) => !current)}
          className="absolute inset-y-0 right-0 rounded-lg px-3 text-sm font-medium text-zinc-600 hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emerald-600 dark:text-zinc-400"
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
      {minLength && (
        <p id={hintId} className="text-xs text-zinc-600 dark:text-zinc-400">
          Use at least {minLength} characters.
        </p>
      )}
    </div>
  );
}

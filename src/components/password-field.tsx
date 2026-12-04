"use client";

import { Eye, EyeSlash } from "@gravity-ui/icons";
import { Description, FieldError, InputGroup, Label, TextField, ToggleButton } from "@heroui/react";
import { useState } from "react";

type PasswordFieldProps = {
  name: string;
  label: string;
  autoComplete: "current-password" | "new-password";
  description?: string;
  autoFocus?: boolean;
};

/** Password input with a show/hide toggle (docs/UI.md §4.1). */
export function PasswordField({ name, label, autoComplete, description, autoFocus }: PasswordFieldProps) {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <TextField fullWidth isRequired name={name} autoComplete={autoComplete} autoFocus={autoFocus}>
      <Label>{label}</Label>
      <InputGroup fullWidth>
        <InputGroup.Input type={isVisible ? "text" : "password"} />
        <InputGroup.Suffix className="pe-0">
          <ToggleButton
            isIconOnly
            aria-label={`Show ${label.toLowerCase()}`}
            size="sm"
            variant="ghost"
            isSelected={isVisible}
            onChange={setIsVisible}
          >
            {isVisible ? <EyeSlash aria-hidden /> : <Eye aria-hidden />}
          </ToggleButton>
        </InputGroup.Suffix>
      </InputGroup>
      {description ? <Description>{description}</Description> : null}
      <FieldError />
    </TextField>
  );
}

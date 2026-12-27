"use client";

import { Eye, EyeSlash } from "@gravity-ui/icons";
import {
  Button,
  Description,
  FieldError,
  Input,
  InputGroup,
  Label,
  TextField,
} from "@heroui/react";
import { useLayoutEffect, useState } from "react";

type Validate = (value: string) => string | null;

type AuthFieldProps = {
  label: string;
  name: string;
  type?: "text" | "email";
  autoComplete: string;
  value: string;
  onChange: (value: string) => void;
  validate: Validate;
};

export function AuthField({ label, ...props }: AuthFieldProps) {
  return (
    <TextField isRequired fullWidth variant="secondary" {...props}>
      <Label>{label}</Label>
      <Input />
      <FieldError className="text-danger-soft-foreground" />
    </TextField>
  );
}

type PasswordFieldProps = {
  autoComplete: "current-password" | "new-password";
  description?: string;
  value: string;
  onChange: (value: string) => void;
  validate: Validate;
};

export function PasswordField({ description, ...props }: PasswordFieldProps) {
  const [isVisible, setIsVisible] = useState(false);

  // Navigating away hides this route instead of unmounting it.
  useLayoutEffect(() => () => setIsVisible(false), []);

  return (
    <TextField
      isRequired
      fullWidth
      variant="secondary"
      name="password"
      {...props}
    >
      <Label>Password</Label>
      <InputGroup fullWidth variant="secondary">
        <InputGroup.Input type={isVisible ? "text" : "password"} />
        <InputGroup.Suffix>
          <Button
            isIconOnly
            variant="ghost"
            aria-label={isVisible ? "Hide password" : "Show password"}
            onPress={() => setIsVisible((current) => !current)}
          >
            {isVisible ? <EyeSlash aria-hidden /> : <Eye aria-hidden />}
          </Button>
        </InputGroup.Suffix>
      </InputGroup>
      {description ? <Description>{description}</Description> : null}
      <FieldError className="text-danger-soft-foreground" />
    </TextField>
  );
}

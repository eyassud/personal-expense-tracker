"use client";

import { Alert, Button } from "@heroui/react";

type ErrorAlertProps = {
  title: string;
  description?: string;
  onRetry?: () => void;
};

export function ErrorAlert({ title, description, onRetry }: ErrorAlertProps) {
  return (
    <Alert status="danger" role="alert">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{title}</Alert.Title>
        {description ? (
          <Alert.Description>{description}</Alert.Description>
        ) : null}
      </Alert.Content>
      {onRetry ? (
        <Button variant="secondary" onPress={onRetry}>
          Try again
        </Button>
      ) : null}
    </Alert>
  );
}

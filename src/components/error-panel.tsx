"use client";

import { Alert, Button, Card } from "@heroui/react";

/** The reference to show for an error from an error boundary, if it has one. */
export function errorReference(error: unknown): string | undefined {
  return error instanceof Error && "digest" in error && typeof error.digest === "string"
    ? error.digest
    : undefined;
}

/**
 * Fallback UI for error boundaries (docs/errors-and-validation.md §6). Never
 * shows the error's message: only a generic text, a retry and the reference.
 */
export function ErrorPanel({ error, retry }: { error: unknown; retry: () => void }) {
  const reference = errorReference(error);
  return (
    <div className="flex w-full justify-center p-4 md:p-8">
      <Card className="w-full max-w-lg">
        <Card.Content className="flex flex-col gap-4">
          <Alert status="danger" role="alert">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>Something went wrong</Alert.Title>
              <Alert.Description>
                This page couldn&apos;t load. Please try again.
                {reference ? ` Reference: ${reference}` : null}
              </Alert.Description>
            </Alert.Content>
          </Alert>
          <Button variant="primary" onPress={retry} className="self-start">
            Try again
          </Button>
        </Card.Content>
      </Card>
    </div>
  );
}

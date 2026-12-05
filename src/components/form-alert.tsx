import { Alert } from "@heroui/react";

import type { FormError } from "@/lib/validation/results";

/**
 * The danger alert at the top of a form (docs/errors-and-validation.md §5).
 * Announced by screen readers when it appears. Renders nothing without an error.
 */
export function FormAlert({ error }: { error?: FormError }) {
  if (!error) return null;
  return (
    <Alert status="danger" role="alert">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{error.title}</Alert.Title>
        {error.description || error.reference ? (
          <Alert.Description>
            {error.description}
            {error.reference ? ` Reference: ${error.reference}` : null}
          </Alert.Description>
        ) : null}
      </Alert.Content>
    </Alert>
  );
}

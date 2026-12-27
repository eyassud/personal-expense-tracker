"use client";

import { ErrorAlert } from "@/app/_components/error-alert";

export default function PageError({ retry }: { retry: () => void }) {
  return (
    <ErrorAlert
      title="Something went wrong."
      description="Your data is safe. Try again in a moment."
      onRetry={() => retry()}
    />
  );
}

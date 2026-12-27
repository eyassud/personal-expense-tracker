"use client";

import "./globals.css";
import { ErrorAlert } from "./_components/error-alert";

export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en-US">
      <body className="bg-background text-foreground">
        <title>Something went wrong | Expense Tracker</title>
        <main className="mx-auto max-w-6xl px-4 py-12">
          <ErrorAlert
            title="Something went wrong."
            description="Your data is safe. Try again in a moment."
            onRetry={() => retry()}
          />
        </main>
      </body>
    </html>
  );
}

"use client";

// global-error replaces the root layout, so it loads the styles itself.
import "./globals.css";

import { ErrorPanel } from "@/components/error-panel";

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        <title>Something went wrong · Expense Tracker</title>
        <main className="flex min-h-dvh items-center justify-center">
          <ErrorPanel error={error} retry={retry} />
        </main>
      </body>
    </html>
  );
}

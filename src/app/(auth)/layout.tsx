import { Typography } from "@heroui/react";

/** Sign-in and sign-up: a centered card with no app shell (docs/UI.md §4.1). */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main id="main" className="flex min-h-dvh flex-col items-center justify-center gap-6 p-4">
      <Typography.Heading level={1} className="text-center">
        Expense Tracker
      </Typography.Heading>
      {children}
    </main>
  );
}

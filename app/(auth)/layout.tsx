import { Typography } from "@heroui/react";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 py-12">
      <Typography weight="semibold">Expense Tracker</Typography>
      {children}
    </main>
  );
}

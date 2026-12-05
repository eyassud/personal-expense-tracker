import { Link } from "@heroui/react";

import { AppHeader } from "./_components/app-header";

/**
 * Shell for every signed-in page. Proxy has already rejected requests without
 * a session cookie; each page and action still calls requireUser() itself
 * (docs/auth.md §4).
 */
export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <Link href="#main" className="sr-only focus:not-sr-only focus:p-2">
        Skip to content
      </Link>
      <AppHeader />
      <main id="main" className="mx-auto w-full max-w-6xl p-4 md:p-8">
        {children}
      </main>
    </div>
  );
}

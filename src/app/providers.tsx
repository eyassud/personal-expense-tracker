"use client";

import { Toast } from "@heroui/react";
import { ThemeProvider } from "next-themes";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { RouterProvider } from "react-aria-components";

/**
 * App-wide client providers (docs/UI.md §2.4): theme, toasts, and client-side
 * routing for HeroUI items that take an `href`.
 */
export function Providers({ children }: { children: ReactNode }) {
  const router = useRouter();

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <RouterProvider navigate={(href) => router.push(href)}>
        {children}
        <Toast.Provider placement="bottom" />
      </RouterProvider>
    </ThemeProvider>
  );
}

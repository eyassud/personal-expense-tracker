"use client";

import { I18nProvider, Toast } from "@heroui/react";
import { ThemeProvider } from "next-themes";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <I18nProvider locale="en-US">
        {children}
        <Toast.Provider placement="bottom end" />
      </I18nProvider>
    </ThemeProvider>
  );
}

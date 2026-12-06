import { buttonVariants, Separator, Skeleton } from "@heroui/react";
import NextLink from "next/link";
import { Suspense } from "react";

import { getCurrentUser } from "@/lib/data/auth";

import { AccountMenu } from "./account-menu";
import { NavLinks } from "./nav-links";
import { ThemeSwitch } from "./theme-switch";

async function CurrentAccountMenu() {
  const user = await getCurrentUser();
  return <AccountMenu name={user.name} email={user.email} />;
}

/** App shell header (docs/UI.md §3.1). */
export function AppHeader() {
  return (
    <>
      <header className="flex items-center justify-between gap-4 p-4">
        <div className="flex items-center gap-2">
          <NextLink href="/app" className={`${buttonVariants({ variant: "ghost" })} font-semibold`}>
            Expense Tracker
          </NextLink>
          <nav aria-label="Primary">
            <NavLinks />
          </nav>
        </div>
        <div className="flex items-center gap-2">
          <Suspense fallback={<Skeleton className="h-6 w-10 rounded-full" />}>
            <ThemeSwitch />
          </Suspense>
          <Suspense fallback={<Skeleton className="size-8 rounded-full" />}>
            <CurrentAccountMenu />
          </Suspense>
        </div>
      </header>
      <Separator />
    </>
  );
}

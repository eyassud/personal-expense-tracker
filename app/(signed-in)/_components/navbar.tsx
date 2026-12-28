import { linkVariants, Skeleton, Surface, Typography } from "@heroui/react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { getProfile } from "@/lib/data/profile";
import { AccountMenu } from "./account-menu";

export function Navbar() {
  return (
    <Surface className="sticky top-0 z-10">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 md:px-6">
        <Link href="/dashboard" className={linkVariants().base()}>
          <Typography weight="semibold">Expense Tracker</Typography>
        </Link>
        <Suspense
          fallback={<Skeleton className="h-11 w-full max-w-16 md:max-w-40" />}
        >
          <Account />
        </Suspense>
      </header>
    </Surface>
  );
}

async function Account() {
  return <AccountMenu profile={await loadProfile()} />;
}

/**
 * This segment's error.tsx does not catch errors from its own layout, so a
 * failure here would replace the whole app with the global error page.
 */
async function loadProfile() {
  try {
    return await getProfile();
  } catch (error) {
    unstable_rethrow(error); // Lets the redirect to /login through.
    console.error("Could not load the profile for the navbar:", error);
    return null;
  }
}

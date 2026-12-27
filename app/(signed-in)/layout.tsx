import { buttonVariants, Form, Surface, Typography } from "@heroui/react";
import { logOut } from "../(auth)/actions";
import { LogOutButton } from "./_components/log-out-button";

/** Shared look only. Each page and data function checks the session itself. */
export default function SignedInLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <a
        href="#main"
        className={`${buttonVariants({ variant: "secondary" })} sr-only focus:not-sr-only`}
      >
        {/* focus:not-sr-only removes the link's own padding. */}
        <span className="px-4 py-2">Skip to main content</span>
      </a>
      <Surface className="sticky top-0 z-10">
        <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 md:px-6">
          <Typography weight="semibold">Expense Tracker</Typography>
          <Form action={logOut}>
            <LogOutButton />
          </Form>
        </header>
      </Surface>
      <main id="main" className="mx-auto max-w-6xl px-4 py-6 md:px-6">
        {children}
      </main>
    </>
  );
}

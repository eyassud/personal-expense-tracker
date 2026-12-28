import { buttonVariants } from "@heroui/react";
import { Navbar } from "./_components/navbar";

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
      <Navbar />
      <main id="main" className="mx-auto max-w-6xl px-4 py-6 md:px-6">
        {children}
      </main>
    </>
  );
}

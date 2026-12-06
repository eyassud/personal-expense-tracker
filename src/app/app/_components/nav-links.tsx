"use client";

import { buttonVariants } from "@heroui/react";
import NextLink from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/app", label: "Overview" },
  { href: "/app/expenses", label: "Expenses" },
  { href: "/app/settings", label: "Settings" },
] as const;

/** Primary navigation; the current page is marked with aria-current (docs/UI.md §3.2). */
export function NavLinks() {
  const pathname = usePathname();
  return (
    <ul className="flex items-center gap-1">
      {LINKS.map(({ href, label }) => {
        const current = href === "/app" ? pathname === "/app" : pathname.startsWith(href);
        return (
          <li key={href}>
            <NextLink
              href={href}
              aria-current={current ? "page" : undefined}
              className={buttonVariants({ variant: current ? "primary" : "ghost", size: "sm" })}
            >
              {label}
            </NextLink>
          </li>
        );
      })}
    </ul>
  );
}

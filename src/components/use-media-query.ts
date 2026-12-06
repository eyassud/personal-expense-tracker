"use client";

import { useSyncExternalStore } from "react";

/**
 * Whether a CSS media query matches. The server and the first client render
 * report `false`, so the mobile variant renders first and hydration always
 * matches (docs/UI.md §5).
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Tailwind's `md` breakpoint (768px). */
export const DESKTOP_QUERY = "(min-width: 768px)";

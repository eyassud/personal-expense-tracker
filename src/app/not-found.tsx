import type { Metadata } from "next";

import { NotFoundPanel } from "@/components/not-found-panel";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center">
      <NotFoundPanel href="/app" linkLabel="Go to Overview" />
    </main>
  );
}

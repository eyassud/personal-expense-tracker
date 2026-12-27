import type { Metadata } from "next";
import { NotFoundMessage } from "./_components/not-found-message";

export const metadata: Metadata = {
  title: "Page not found | Expense Tracker",
};

export default function NotFound() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-12">
      <NotFoundMessage />
    </main>
  );
}

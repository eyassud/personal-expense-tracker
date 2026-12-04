import { redirect } from "next/navigation";

import { getVerifiedUser } from "@/lib/auth/session";

/**
 * Sends signed-in visitors on to /app (docs/routing.md §3). Render it inside
 * <Suspense>: it reads cookies, so it can't be part of the static shell.
 */
export async function RedirectIfSignedIn() {
  if (await getVerifiedUser()) redirect("/app");
  return null;
}

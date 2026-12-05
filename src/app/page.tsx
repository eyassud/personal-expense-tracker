import { redirect } from "next/navigation";

/**
 * Entry point (docs/routing.md §2). Always sends visitors to /app; Proxy then
 * redirects signed-out visitors to /sign-in.
 */
export default function Home() {
  redirect("/app");
}

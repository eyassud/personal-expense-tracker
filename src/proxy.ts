import { withAuth } from "next-auth/middleware";

/**
 * Route protection for /app/* (docs/routing.md §3). Redirects requests with no
 * valid session JWT to /sign-in?callbackUrl=…. It doesn't check the database:
 * requireUser() in every page and action also rejects revoked sessions.
 * Keep this file light: it runs on every matched request.
 */
export default withAuth({
  pages: { signIn: "/sign-in" },
});

export const config = {
  matcher: ["/app/:path*"],
};

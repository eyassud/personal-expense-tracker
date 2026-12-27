import type { NextAuthConfig } from "next-auth";

const PUBLIC_PATHS = new Set(["/login", "/signup", "/api/health"]);

/** Shared with proxy.ts, so keep database and password code out of here. */
export const authConfig = {
  providers: [],
  pages: { signIn: "/login" },
  session: { strategy: "jwt", maxAge: 7 * 24 * 60 * 60 },
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      if (auth?.user || PUBLIC_PATHS.has(nextUrl.pathname)) return true;
      if (nextUrl.pathname.startsWith("/api/")) {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
      }
      return false; // NextAuth redirects to /login with a callbackUrl.
    },
  },
} satisfies NextAuthConfig;
